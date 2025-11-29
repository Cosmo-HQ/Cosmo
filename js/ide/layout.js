// Layout and generic UI helpers for CosmoIDE
// This module attaches layout-related methods onto an existing CosmoIDE instance.

export function attachLayoutMethods(ide) {
  ide.showToast = function showToast(message, type = 'info') {
    // Ensure a shared container exists for stacking toasts
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    // Enforce a maximum of 6 visible toasts: remove oldest when exceeding
    while (container.children.length > 6) {
      container.removeChild(container.firstElementChild);
    }

    setTimeout(() => toast.classList.add('show'), 10);

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  };

  ide.toggleAIPanel = function toggleAIPanel() {
    const aiPanel = document.getElementById('ai-panel');
    if (aiPanel) {
      aiPanel.classList.toggle('hidden');
    }
  };

  ide.toggleTerminal = function toggleTerminal() {
    const terminal = document.getElementById('terminal-container');
    if (terminal) {
      terminal.classList.toggle('hidden');
    }
  };

  ide.runCode = function runCode() {
    console.log('Running code...');
    this.showToast('Running code...', 'info');
  };

  ide.initTerminalUI = function initTerminalUI() {
    try {
      const clearButton = document.getElementById('clear-terminal');
      const toggleButton = document.getElementById('toggle-terminal');
      const terminal = document.getElementById('terminal');

      if (clearButton && terminal) {
        clearButton.addEventListener('click', () => {
          terminal.innerHTML = `
          <div class="terminal-line">Cosmo IDE v1.0.0</div>
          <div class="terminal-line">Type 'help' for available commands</div>
          <div class="terminal-line">$ <span class="terminal-input" id="terminal-input" contenteditable="true"></span></div>
        `;
          const input = terminal.querySelector('#terminal-input');
          if (input) {
            input.focus();
          }
        });
      }

      if (toggleButton) {
        toggleButton.addEventListener('click', () => {
          this.toggleTerminal?.();
        });
      }
    } catch (error) {
      console.warn('Error initializing terminal UI:', error);
    }
  };
}
