// Tab and editor utilities for CosmoIDE
// This module attaches editor/tab-related methods onto an existing CosmoIDE instance.

export function attachTabMethods(ide) {
  ide.initEditorIfNeeded = function initEditorIfNeeded() {
    if (!this.editor) {
      this.setupCodeMirror?.();
    }
    const editorWrapper = document.querySelector('.editor-wrapper');
    const editorTabs = document.getElementById('editor-tabs');
    if (editorWrapper) editorWrapper.style.display = 'block';
    if (editorTabs) editorTabs.style.display = 'flex';
  };

  ide.openFileInPreview = async function openFileInPreview(handle, name) {
    this.initEditorIfNeeded();
    const existingForHandle = await this._findTabByHandle(handle);
    if (existingForHandle && !existingForHandle.isPreview) {
      this._activateTab(existingForHandle.id);
      return;
    }
    const content = await this._readFileText(handle);
    const doc = new CodeMirror.Doc(content, this._modeFromName(name));
    const existingPreview = this.previewTabId && this._findTab(this.previewTabId);
    if (existingPreview) {
      existingPreview.name = name;
      existingPreview.handle = handle;
      existingPreview.doc = doc;
      this._updateTabLabel(existingPreview.id);
      this._activateTab(existingPreview.id);
    } else {
      const id = this._nextTabId();
      const tab = { id, name, handle, doc, isPreview: true, isDirty: false };
      this.tabs.push(tab);
      this.previewTabId = id;
      this._renderTab(tab);
      this._activateTab(id);
    }
  };

  ide.openFilePermanent = async function openFilePermanent(handle, name) {
    this.initEditorIfNeeded();
    const existingForHandle = await this._findTabByHandle(handle);
    if (existingForHandle && !existingForHandle.isPreview) {
      existingForHandle.name = name;
      existingForHandle.handle = handle;
      this._updateTabLabel(existingForHandle.id);
      this._activateTab(existingForHandle.id);
      return;
    }
    const preview = this.previewTabId && this._findTab(this.previewTabId);
    if (preview && (await this._handlesEqual(preview.handle, handle))) {
      preview.isPreview = false;
      this.previewTabId = null;
      this._updateTabLabel(preview.id);
      this._activateTab(preview.id);
      return;
    }
    const content = await this._readFileText(handle);
    const doc = new CodeMirror.Doc(content, this._modeFromName(name));
    const id = this._nextTabId();
    const tab = { id, name, handle, doc, isPreview: false, isDirty: false };
    this.tabs.push(tab);
    this._renderTab(tab);
    this._activateTab(id);
  };

  ide._handlesEqual = async function _handlesEqual(a, b) {
    try { return a && b && await a.isSameEntry(b); } catch { return false; }
  };

  ide._nextTabId = function _nextTabId() {
    return `t${this._tabIdSeq++}`;
  };

  ide._findTab = function _findTab(id) {
    return this.tabs.find(t => t.id === id);
  };

  ide._findTabByHandle = async function _findTabByHandle(handle) {
    for (const tab of this.tabs) {
      if (await this._handlesEqual(tab.handle, handle)) return tab;
    }
    return null;
  };

  ide._modeFromName = function _modeFromName(name = '') {
    const ext = name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'js':
      case 'mjs':
      case 'cjs':
        return 'javascript';
      case 'ts':
        return 'text/typescript';
      case 'md':
        return 'markdown';
      case 'html':
      case 'htm':
        return 'htmlmixed';
      case 'css':
        return 'css';
      case 'json':
        return 'application/json';
      default:
        return 'text/plain';
    }
  };

  ide._readFileText = async function _readFileText(handle) {
    const file = await handle.getFile();
    return await file.text();
  };

  ide._writeFileText = async function _writeFileText(handle, text) {
    if (!handle) return;
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
  };

  ide._renderTab = function _renderTab(tab) {
    const tabsEl = document.getElementById('editor-tabs');
    if (!tabsEl) return;
    const el = document.createElement('div');
    el.className = 'editor-tab';
    el.dataset.tabId = tab.id;
    el.innerHTML = `
      <span class="name tab-label"></span>
      <span class="close material-symbols-rounded">close</span>
    `;
    el.addEventListener('click', (e) => {
      if (e.target && e.target.classList.contains('close')) return;
      this._activateTab(tab.id);
    });
    const closeBtn = el.querySelector('.close');
    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._closeTab(tab.id);
    });
    closeBtn?.addEventListener('mouseenter', () => {
      const t = this._findTab(tab.id);
      if (!t) return;
      if (t.isDirty && !t.isPreview) {
        closeBtn.textContent = 'close';
      }
    });
    closeBtn?.addEventListener('mouseleave', () => {
      const t = this._findTab(tab.id);
      if (!t) return;
      if (t.isDirty && !t.isPreview) {
        closeBtn.textContent = 'fiber_manual_record';
      }
    });
    tabsEl.appendChild(el);
    this._updateTabLabel(tab.id);
  };

  ide._updateTabLabel = function _updateTabLabel(id) {
    const tab = this._findTab(id);
    if (!tab) return;
    const tabsEl = document.getElementById('editor-tabs');
    const el = tabsEl?.querySelector(`[data-tab-id="${id}"]`);
    if (!el) return;
    const label = el.querySelector('.tab-label');
    const closeBtn = el.querySelector('.close');
    label.textContent = tab.name;
    const isDirty = !!tab.isDirty && !tab.isPreview;
    if (closeBtn) {
      closeBtn.textContent = isDirty ? 'fiber_manual_record' : 'close';
      closeBtn.classList.toggle('dirty', isDirty);
    }
    el.classList.toggle('preview', !!tab.isPreview);
    el.classList.toggle('active', this.activeTabId === id);
  };

  ide._activateTab = function _activateTab(id) {
    const tab = this._findTab(id);
    if (!tab) return;
    this.activeTabId = id;
    const tabsEl = document.getElementById('editor-tabs');
    tabsEl?.querySelectorAll('.editor-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.tabId === id);
    });
    if (this.editor) this.editor.swapDoc(tab.doc);
    if (tab.isPreview) this.previewTabId = id;
  };

  ide._closeTab = function _closeTab(id) {
    const tab = this._findTab(id);
    if (!tab) return;
    if (tab.isDirty) {
      console.log('Attempting to close dirty tab', tab.name);
      this._showDirtyCloseModal(id);
      return;
    }
    this._forceCloseTab(id);
  };

  ide._forceCloseTab = function _forceCloseTab(id) {
    const tab = this._findTab(id);
    if (!tab) return;
    this.tabs = this.tabs.filter(t => t.id !== id);
    if (this.previewTabId === id) this.previewTabId = null;
    const tabsEl = document.getElementById('editor-tabs');
    const el = tabsEl?.querySelector(`[data-tab-id="${id}"]`);
    el?.remove();
    if (this.activeTabId !== id) return;
    const remaining = this.tabs;
    if (remaining.length === 0) {
      this.activeTabId = null;
      if (this.editor) {
        this.editor.setValue('// Welcome to Cosmo IDE\n// Start coding here...');
      }
      return;
    }
    const index = Math.max(0, remaining.length - 1);
    const nextTab = remaining[index];
    this._activateTab(nextTab.id);
  };

  ide.saveActiveFile = async function saveActiveFile() {
    if (!this.activeTabId) return;
    const tab = this._findTab(this.activeTabId);
    if (!tab) return;
    if (!tab.handle || !tab.doc) {
      console.warn('saveActiveFile: no handle/doc for tab', tab);
      return;
    }
    console.log('Saving active file', tab.name);
    await this._writeFileText(tab.handle, tab.doc.getValue());
    tab.isDirty = false;
    this._updateTabLabel(tab.id);
  };

  ide.saveAllFiles = async function saveAllFiles() {
    const saves = [];
    for (const tab of this.tabs) {
      if (tab.handle && tab.doc && tab.isDirty) {
        console.log('Saving dirty file', tab.name);
        saves.push(this._writeFileText(tab.handle, tab.doc.getValue()).then(() => {
          tab.isDirty = false;
          this._updateTabLabel(tab.id);
        }));
      }
    }
    await Promise.all(saves);
  };

  ide._showDirtyCloseModal = function _showDirtyCloseModal(tabId) {
    const modal = document.getElementById('dirty-close-modal');
    if (!modal) {
      console.warn('dirty-close-modal element not found, force-closing tab');
      this._forceCloseTab(tabId);
      return;
    }
    this._pendingDirtyCloseTabId = tabId;
    modal.style.display = 'flex';
    requestAnimationFrame(() => {
      modal.classList.add('active');
      modal.style.opacity = '1';
      modal.style.visibility = 'visible';
    });
  };
}
