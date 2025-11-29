// Menu bar wiring utilities for CosmoIDE
// This module attaches menu-related methods onto an existing CosmoIDE instance.

export function attachMenuMethods(ide) {
  /** Initialize top menu bar interactions and wire commands */
  ide.initMenuBar = function initMenuBar() {
    const openDropdown = (name) => {
      // Close all, then open the requested one (native behavior)
      document.querySelectorAll('.menu-dropdown').forEach(d => d.classList.remove('open'));
      const dd = document.querySelector(`.menu-dropdown[data-dropdown="${name}"]`);
      if (dd) dd.classList.add('open');
    };
    const closeDropdowns = () => document.querySelectorAll('.menu-dropdown').forEach(d => d.classList.remove('open'));

    // Toggle dropdowns
    document.querySelectorAll('.menu-item').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = btn.getAttribute('data-menu');
        const dd = document.querySelector(`.menu-dropdown[data-dropdown="${name}"]`);
        const willOpen = dd && !dd.classList.contains('open');
        closeDropdowns();
        if (willOpen) openDropdown(name);
      });
    });
    // Hover to switch when any dropdown is already open (native menu behavior)
    const anyOpen = () => !!document.querySelector('.menu-dropdown.open');
    document.querySelectorAll('.menu-item').forEach(btn => {
      btn.addEventListener('mouseenter', () => {
        if (!anyOpen()) return;
        const name = btn.getAttribute('data-menu');
        openDropdown(name);
      });
    });
    // Click anywhere else to close
    document.addEventListener('click', closeDropdowns);

    // Command handlers
    const cmd = (selector, handler) => {
      document.querySelectorAll(`.menu-command[data-action="${selector}"]`).forEach(el => {
        el.addEventListener('click', async () => {
          closeDropdowns();
          try { await handler(); } catch (e) { console.error('Menu command error', selector, e); }
        });
      });
    };

    // File menu
    cmd('file-open-projects-folder', async () => {
      await this.requestAccess();
    });
    cmd('file-change-projects-folder', async () => {
      await this.clearStoredDirectoryHandle();
      await this.requestAccess();
    });
    cmd('file-new-project', async () => {
      if (!this.projectsRootHandle) { this.showToast('Select a Projects Folder first', 'warning'); return; }
      const name = prompt('New project folder name:');
      if (!name) return;
      await this.projectsRootHandle.getDirectoryHandle(name, { create: true });
      await this.showProjectsScreen(this.projectsRootHandle);
    });
    cmd('file-open-project', async () => {
      if (!this.projectsRootHandle) { this.showToast('Select a Projects Folder first', 'warning'); return; }
      // Simple chooser: list subfolders and prompt for name for now
      const names = [];
      for await (const entry of this.projectsRootHandle.values()) {
        if (entry.kind === 'directory') names.push(entry.name);
      }
      const pick = prompt(`Open project by name:\n${names.join('\n')}`);
      if (!pick) return;
      try {
        const handle = await this.projectsRootHandle.getDirectoryHandle(pick);
        await this.openProjectHandle(handle);
      } catch (e) {
        this.showToast('Project not found', 'error');
      }
    });
    cmd('file-save', async () => {
      await this.saveActiveFile();
    });
    cmd('file-save-all', async () => {
      await this.saveAllFiles();
    });
    cmd('file-close-project', async () => {
      await this.closeProject();
    });

    // Edit menu basic bindings
    cmd('edit-undo', async () => document.execCommand?.('undo'));
    cmd('edit-redo', async () => document.execCommand?.('redo'));
    cmd('edit-cut', async () => document.execCommand?.('cut'));
    cmd('edit-copy', async () => document.execCommand?.('copy'));
    cmd('edit-paste', async () => document.execCommand?.('paste'));

    // View menu
    cmd('view-toggle-sidebar', async () => document.getElementById('sidebar')?.classList.toggle('hidden'));
    cmd('view-toggle-terminal', async () => this.toggleTerminal());
    cmd('view-toggle-ai', async () => document.getElementById('ai-panel')?.classList.toggle('hidden'));
  };
}
