// Toolbar wiring utilities for CosmoIDE
// This module attaches toolbar-related methods onto an existing CosmoIDE instance.

export function attachToolbarMethods(ide) {
  ide.initToolbar = function initToolbar() {
    try {
      const elements = {
        'new-file-btn': () => console.warn('New file action is not implemented yet.'),
        'new-folder-btn': () => console.warn('New folder action is not implemented yet.'),
        'save-file-btn': () => {
          if (this.saveActiveFile) return this.saveActiveFile();
          console.warn('CosmoIDE.saveActiveFile is not available');
        },
        'run-code-btn': () => {
          if (this.runCode) return this.runCode();
          console.warn('CosmoIDE.runCode is not available');
        },
        'toggle-terminal-btn': () => {
          if (this.toggleTerminal) return this.toggleTerminal();
          console.warn('CosmoIDE.toggleTerminal is not available');
        },
        'toggle-ai-panel-btn': () => {
          if (this.toggleAIPanel) return this.toggleAIPanel();
          console.warn('CosmoIDE.toggleAIPanel is not available');
        },
      };

      Object.entries(elements).forEach(([id, handler]) => {
        const element = document.getElementById(id);
        if (element) {
          element.addEventListener('click', handler.bind(this));
        }
      });
    } catch (error) {
      console.warn('Error setting up toolbar event listeners:', error);
    }
  };
}
