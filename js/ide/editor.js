// CodeMirror editor bootstrap utilities for CosmoIDE
// This module attaches editor-setup methods onto an existing CosmoIDE instance.

export function attachEditorMethods(ide) {
  ide.setupCodeMirror = function setupCodeMirror() {
    const editorElement = document.getElementById('editor');
    if (!editorElement) {
      console.error('Editor element not found');
      return;
    }

    try {
      // Add passive event listeners for better scroll performance
      const originalAddEventListener = EventTarget.prototype.addEventListener;

      // Only override if not already overridden
      if (!EventTarget.prototype._addEventListenerOriginal) {
        EventTarget.prototype._addEventListenerOriginal = originalAddEventListener;
        EventTarget.prototype.addEventListener = function(type, listener, options) {
          const isScrollBlocking = ['touchstart', 'touchmove', 'mousewheel'].includes(type);
          if (isScrollBlocking) {
            options = typeof options === 'boolean' ?
              { capture: options, passive: true } :
              { ...options, passive: true };
          }
          return this._addEventListenerOriginal(type, listener, options);
        };
      }

      // Initialize CodeMirror
      this.editor = CodeMirror(editorElement, {
        mode: 'javascript',
        theme: 'dracula',
        lineNumbers: true,
        lineWrapping: false,
        indentUnit: 4,
        tabSize: 4,
        indentWithTabs: false,
        autoCloseBrackets: true,
        matchBrackets: true,
        autoCloseTags: true,
        foldGutter: true,
        gutters: ['CodeMirror-linenumbers', 'CodeMirror-foldgutter'],
        extraKeys: {
          'Ctrl-Space': 'autocomplete',
          'Ctrl-Enter': () => this.runCode(),
          'Ctrl-S': (cm, e) => { e?.preventDefault?.(); this.saveActiveFile(); },
          'Cmd-S': (cm, e) => { e?.preventDefault?.(); this.saveActiveFile(); }
        }
      });

      // Set default content
      this.editor.setValue('// Welcome to Cosmo IDE\n// Start coding here...');

      // Auto-pin preview tabs when they are edited, and track dirty state
      this.editor.on('change', () => {
        if (!this.activeTabId) return;
        const tab = this._findTab(this.activeTabId);
        if (!tab) return;
        if (tab.isPreview) {
          tab.isPreview = false;
          if (this.previewTabId === tab.id) {
            this.previewTabId = null;
          }
        }
        tab.isDirty = true;
        this._updateTabLabel(tab.id);
      });

      // Wire dirty close modal buttons once
      const modal = document.getElementById('dirty-close-modal');
      if (modal && !modal.dataset.bound) {
        modal.dataset.bound = '1';
        const saveBtn = modal.querySelector('[data-action="dirty-save"]');
        const dontBtn = modal.querySelector('[data-action="dirty-dont-save"]');
        const cancelBtn = modal.querySelector('[data-action="dirty-cancel"]');
        const hide = () => {
          modal.classList.remove('active');
          modal.style.display = 'none';
          modal.style.opacity = '0';
          modal.style.visibility = 'hidden';
        };

        saveBtn?.addEventListener('click', async () => {
          const id = this._pendingDirtyCloseTabId;
          if (!id) { hide(); return; }
          const tab = this._findTab(id);
          if (id === this.activeTabId) {
            // Use the normal save path for the active tab
            await this.saveActiveFile();
          } else if (tab && tab.handle && tab.doc) {
            // Fallback for saving a non-active dirty tab
            await this._writeFileText(tab.handle, tab.doc.getValue());
            tab.isDirty = false;
            this._updateTabLabel(tab.id);
          }
          hide();
          this._forceCloseTab(id);
          this._pendingDirtyCloseTabId = null;
        });

        dontBtn?.addEventListener('click', () => {
          const id = this._pendingDirtyCloseTabId;
          if (!id) { hide(); return; }
          const tab = this._findTab(id);
          if (tab) tab.isDirty = false;
          hide();
          this._forceCloseTab(id);
          this._pendingDirtyCloseTabId = null;
        });

        cancelBtn?.addEventListener('click', () => {
          this._pendingDirtyCloseTabId = null;
          hide();
        });
      }

    } catch (error) {
      console.error('Error initializing CodeMirror:', error);
      this.showToast('Failed to initialize editor', 'error');
    }
  };
}
