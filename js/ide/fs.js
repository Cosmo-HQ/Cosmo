// File system utilities for CosmoIDE
// This module attaches file system–related methods onto an existing CosmoIDE instance.

export function attachFileSystemMethods(ide) {
  // NOTE: All methods are defined as regular functions so that `this` inside them
  // still refers to the CosmoIDE instance when called as ide.method().

  ide.openIDB = async function openIDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('cosmo-ide', 1);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('handles')) {
          db.createObjectStore('handles', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  };

  ide.getStoredDirectoryHandle = async function getStoredDirectoryHandle() {
    console.log('[FileSystem] getStoredDirectoryHandle called');

    if (!window.showDirectoryPicker) {
      console.warn('[FileSystem] File System Access API not supported');
      return null;
    }

    if (window._tempDirectoryHandle) {
      console.log('[FileSystem] Found handle in window._tempDirectoryHandle');
      return window._tempDirectoryHandle;
    }

    try {
      console.log('[FileSystem] Attempting to restore handle from IndexedDB');
      const db = await this.openIDB();
      const tx = db.transaction('handles', 'readonly');
      const store = tx.objectStore('handles');

      const result = await new Promise((resolve, reject) => {
        const request = store.get('storage');
        request.onsuccess = () => {
          console.log('[FileSystem] Retrieved handle from IndexedDB:', request.result ? 'found' : 'not found');
          resolve(request.result);
        };
        request.onerror = (e) => {
          console.error('[FileSystem] Error accessing IndexedDB:', e);
          reject(e);
        };
      });

      if (result?.handle) {
        console.log('[FileSystem] Found stored directory handle in IndexedDB');
        window._tempDirectoryHandle = result.handle;
        return result.handle;
      } else {
        console.log('[FileSystem] No stored directory handle found in IndexedDB');
      }
    } catch (e) {
      console.warn('[FileSystem] Error accessing stored handle from IndexedDB:', e);
    }

    try {
      const storedRef = localStorage.getItem('directoryHandle');
      if (storedRef) {
        console.log('[FileSystem] Found directory reference in localStorage');
        console.log('[FileSystem] Note: Full handle cannot be restored from localStorage, only a reference exists');
      }
    } catch (e) {
      console.warn('[FileSystem] Error checking localStorage for directory reference:', e);
    }

    return null;
  };

  ide.restoreDirectoryAccess = async function restoreDirectoryAccess() {
    if (!window.showDirectoryPicker) {
      console.warn('[FileSystem] File System Access API not supported');
      return null;
    }

    try {
      const handle = await window.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'documents',
        id: 'cosmo-ide-workspace'
      });

      if (!handle || typeof handle !== 'object' || !handle.kind || handle.kind !== 'directory') {
        throw new Error('Invalid directory handle');
      }

      let permission = await handle.queryPermission({ mode: 'readwrite' });

      if (permission === 'prompt') {
        console.log('[FileSystem] Requesting directory permission...');
        permission = await handle.requestPermission({ mode: 'readwrite' });
      }

      if (permission === 'granted') {
        window._tempDirectoryHandle = handle;
        await this.storeDirectoryHandle(handle);
        return handle;
      }

      console.warn(`[FileSystem] Permission not granted (${permission}) for directory: ${handle.name}`);
      return null;
    } catch (error) {
      console.error('[FileSystem] Error in restoreDirectoryAccess:', error);
      return null;
    }
  };

  ide.storeDirectoryHandle = async function storeDirectoryHandle(handle) {
    if (!handle) return false;

    console.log('[FileSystem] Storing directory handle...');

    try {
      const db = await this.openIDB();
      const tx = db.transaction('handles', 'readwrite');
      const store = tx.objectStore('handles');

      await new Promise((resolve, reject) => {
        const request = store.put({
          id: 'storage',
          handle: handle,
          timestamp: Date.now()
        });
        request.onsuccess = () => {
          console.log('[FileSystem] Successfully stored handle in IndexedDB');
          resolve();
        };
        request.onerror = (error) => {
          console.error('[FileSystem] Error storing handle in IndexedDB:', error);
          reject(error);
        };
      });

      try {
        const handleRef = {
          kind: 'directory',
          name: handle.name,
          timestamp: Date.now()
        };

        localStorage.setItem('directoryHandle', JSON.stringify(handleRef));
        console.log('[FileSystem] Stored directory reference in localStorage');
      } catch (e) {
        console.warn('[FileSystem] Could not store in localStorage:', e);
      }

      window._tempDirectoryHandle = handle;
      return true;
    } catch (error) {
      console.error('[FileSystem] Could not store directory handle:', error);
      return false;
    }
  };

  ide.showFileSystemAccessUI = function showFileSystemAccessUI() {
    const fileExplorer = document.getElementById('file-explorer');
    if (!fileExplorer) return;

    fileExplorer.innerHTML = '';

    const accessUI = document.createElement('div');
    accessUI.className = 'file-explorer-access';
    accessUI.innerHTML = `
      <div class="access-prompt">
        <h3>Workspace Access Required</h3>
        <p>File system access is required to load and save files.</p>
        <button id="grant-access-btn" class="primary-button">
          <span class="button-icon">📁</span>
          Select Workspace Folder
        </button>
        <p class="hint">Your files are stored locally and never uploaded to any server.</p>
      </div>
    `;

    const grantButton = accessUI.querySelector('#grant-access-btn');
    if (grantButton) {
      grantButton.addEventListener('click', async () => {
        grantButton.disabled = true;
        grantButton.innerHTML = '<span class="button-icon">⏳</span> Requesting access...';

        try {
          const granted = await this.requestAccess();
          if (!granted) {
            throw new Error('Access was not granted');
          }
        } catch (error) {
          console.error('Error requesting access:', error);
          grantButton.innerHTML = '❌ Error - Click to try again';
          grantButton.disabled = false;

          const errorMsg = document.createElement('div');
          errorMsg.className = 'error-message';
          errorMsg.textContent = `Error: ${error.message || 'Could not access folder'}`;
          accessUI.appendChild(errorMsg);

          setTimeout(() => {
            grantButton.innerHTML = '<span class="button-icon">📁</span> Select Workspace Folder';
            grantButton.disabled = false;
          }, 2000);
        }
      });
    }

    fileExplorer.appendChild(accessUI);
  };

  ide.closeProject = async function closeProject() {
    this.currentProjectHandle = null;
    const mainView = document.getElementById('main-view');
    const editorWrapper = document.querySelector('.editor-wrapper');
    const editorTabs = document.getElementById('editor-tabs');
    const fileExplorer = document.getElementById('file-explorer');
    if (mainView) mainView.style.display = 'block';
    if (editorWrapper) editorWrapper.style.display = 'none';
    if (editorTabs) editorTabs.style.display = 'none';
    // Reflect no folder open state in explorer
    if (fileExplorer) {
      fileExplorer.innerHTML = '<div class="file-explorer-no-folder">No folder open</div>';
    }
    if (this.projectsRootHandle) {
      await this.showProjectsScreen(this.projectsRootHandle);
    } else {
      // Keep explorer minimal; show simple access UI only when first launching
      this.showFileSystemAccessUI();
    }
  };

  ide.showReconnectUI = function showReconnectUI(handle) {
    if (document.getElementById('fs-reconnect-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'fs-reconnect-modal';
    modal.style.position = 'fixed';
    modal.style.left = '0';
    modal.style.top = '0';
    modal.style.right = '0';
    modal.style.bottom = '0';
    modal.style.background = 'rgba(0,0,0,0.6)';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '9999';

    modal.innerHTML = `
      <div id="fs-reconnect-modal-card" style="background:#1e1e1e;color:#ffffff;border-radius:8px;padding:20px;max-width:480px;width:100%;box-shadow:0 8px 24px rgba(0,0,0,0.6);">
        <h2 style="margin-top:0;">Reconnect Workspace</h2>
        <p>We remember your previous folder. Click below to restore access.</p>
        <p style="font-size:0.9rem;opacity:0.8;">When the browser dialog appears, you can choose <strong>Allow on every visit</strong> for smoother reopen.</p>
        <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:1rem;">
          <button id="reconnect-access-btn" style="background-color: #007bff; color: #ffffff; border: none; padding: 8px 16px; font-size: 16px; cursor: pointer; border-radius: 4px;">
            <span class="button-icon">🔐</span>
            Reconnect to "${(handle && handle.name) ? handle.name : 'previous folder'}"
          </button>
          <button id="pick-different-folder-btn" class="secondary-button">Choose another folder</button>
          <button id="cancel-reconnect-btn" class="secondary-button">Cancel</button>
        </div>
        <p class="hint" style="margin-top:1rem;">Permission requests must be triggered by a click for security.</p>
      </div>
    `;

    const reconnectBtn = modal.querySelector('#reconnect-access-btn');
    const pickOtherBtn = modal.querySelector('#pick-different-folder-btn');
    const cancelBtn = modal.querySelector('#cancel-reconnect-btn');
    const originalReconnectLabel = reconnectBtn ? reconnectBtn.innerHTML : '';

    const closeModal = () => {
      modal.remove();
    };

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        closeModal();
      });
    }

    if (reconnectBtn) {
      reconnectBtn.addEventListener('click', async () => {
        reconnectBtn.disabled = true;
        reconnectBtn.innerHTML = '<span class="button-icon">⏳</span> Requesting permission...';
        try {
          let perm = await handle.queryPermission({ mode: 'readwrite' });
          if (perm !== 'granted') {
            perm = await handle.requestPermission({ mode: 'readwrite' });
          }
          if (perm !== 'granted') {
            throw new Error('Permission not granted');
          }
          window._tempDirectoryHandle = handle;
          await this.storeDirectoryHandle(handle);
          this.fileSystem = handle;
          this.projectsRootHandle = handle;
          closeModal();
          await this.showProjectsScreen(handle);
        } catch (error) {
          console.error('[FileSystem] Reconnect failed:', error);
          this.showToast('Could not restore access. You can pick a folder instead.', 'warning');
          reconnectBtn.disabled = false;
          reconnectBtn.innerHTML = originalReconnectLabel || '<span class="button-icon">🔐</span> Reconnect to previous folder';
        }
      });
    }

    if (pickOtherBtn) {
      pickOtherBtn.addEventListener('click', async () => {
        pickOtherBtn.disabled = true;
        try {
          closeModal();
          const result = await this.requestAccess();
          if (!result) {
            pickOtherBtn.disabled = false;
          }
        } catch (e) {
          pickOtherBtn.disabled = false;
        }
      });
    }

    document.body.appendChild(modal);
  };

  ide.showProjectsScreen = async function showProjectsScreen(rootHandle) {
    if (!rootHandle) return this.showFileSystemAccessUI();
    this.projectsRootHandle = rootHandle;

    const mainView = document.getElementById('main-view');
    const editorWrapper = document.querySelector('.editor-wrapper');
    const editorTabs = document.getElementById('editor-tabs');
    if (!mainView) return;

    mainView.style.display = 'block';
    if (editorWrapper) editorWrapper.style.display = 'none';
    if (editorTabs) editorTabs.style.display = 'none';

    const perm = await rootHandle.queryPermission({ mode: 'read' });
    if (perm !== 'granted') {
      return this.showReconnectUI(rootHandle);
    }

    mainView.innerHTML = `
      <div class="file-explorer-loading">Loading projects...</div>
    `;

    const projects = [];
    try {
      for await (const entry of rootHandle.values()) {
        if (entry.kind === 'directory') {
          projects.push({ name: entry.name, handle: entry });
        }
      }
      projects.sort((a, b) => a.name.localeCompare(b.name));
    } catch (e) {
      console.error('[Projects] Failed to enumerate projects:', e);
      this.showToast('Failed to list projects', 'error');
    }

    const container = document.createElement('div');
    container.className = 'projects-screen';
    container.innerHTML = `
      <div class="projects-header">
        <div class="projects-title">Projects in "${rootHandle.name}"</div>
        <div class="projects-actions">
          <button id="projects-new" class="primary-button">New Project</button>
          <button id="projects-refresh" class="secondary-button">Refresh</button>
          <button id="projects-change" class="secondary-button">Change Projects Folder</button>
        </div>
      </div>
      <div class="projects-list">
        ${projects.length === 0 ? '<div class="empty-state">No projects yet. Create one to get started.</div>' :
          projects.map(p => `
            <div class="project-item">
              <div class="project-name">${p.name}</div>
              <div class="project-actions">
                <button class="open-project-btn" data-project="${encodeURIComponent(p.name)}">Open</button>
              </div>
            </div>
          `).join('')}
      </div>
    `;

    container.querySelector('#projects-new')?.addEventListener('click', async () => {
      try {
        const name = prompt('New project folder name:');
        if (!name) return;
        const dir = await rootHandle.getDirectoryHandle(name, { create: true });
        this.showToast(`Created project: ${name}`, 'success');
        await this.showProjectsScreen(rootHandle);
      } catch (e) {
        console.error('[Projects] Create failed:', e);
        this.showToast('Could not create project', 'error');
      }
    });

    container.querySelector('#projects-refresh')?.addEventListener('click', () => this.showProjectsScreen(rootHandle));

    container.querySelector('#projects-change')?.addEventListener('click', async () => {
      await this.clearStoredDirectoryHandle();
      this.showFileSystemAccessUI();
    });

    container.querySelectorAll('.open-project-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = decodeURIComponent(btn.getAttribute('data-project'));
        try {
          const projHandle = await rootHandle.getDirectoryHandle(name);
          await this.openProjectHandle(projHandle);
        } catch (e) {
          console.error('[Projects] Open failed:', e);
          this.showToast('Could not open project', 'error');
        }
      });
    });

    mainView.innerHTML = '';
    mainView.appendChild(container);
  };

  ide.openProjectHandle = async function openProjectHandle(projectHandle) {
    if (!projectHandle) return;
    this.currentProjectHandle = projectHandle;

    const mainView = document.getElementById('main-view');
    const editorWrapper = document.querySelector('.editor-wrapper');
    const editorTabs = document.getElementById('editor-tabs');
    const fileExplorer = document.getElementById('file-explorer');
    if (!fileExplorer) return;

    if (mainView) mainView.style.display = 'none';
    if (editorWrapper) editorWrapper.style.display = 'block';
    if (editorTabs) editorTabs.style.display = 'flex';

    fileExplorer.innerHTML = '<div class="loading">Loading project...</div>';
    await this.loadDirectoryContents(projectHandle);
  };

  ide.requestAccess = async function requestAccess() {
    console.log('[FileSystem] Requesting directory access...');

    try {
      const fileExplorer = document.getElementById('file-explorer');
      if (fileExplorer) {
        fileExplorer.innerHTML = '<div class="loading">Please select a directory...</div>';
      }

      console.log('[FileSystem] Requesting new directory...');
      const dirHandle = await window.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'documents',
        id: 'cosmo-ide-workspace'
      });

      if (!dirHandle || typeof dirHandle !== 'object' || !dirHandle.kind || dirHandle.kind !== 'directory') {
        throw new Error('Invalid directory handle');
      }

      const permission = await dirHandle.requestPermission({ mode: 'readwrite' });

      if (permission !== 'granted') {
        console.warn('[FileSystem] Permission not granted for directory:', dirHandle.name);
        this.showToast('Permission denied. File system access is required to continue.', 'error');
        return false;
      }

      this.fileSystem = dirHandle;
      window._tempDirectoryHandle = dirHandle;

      try {
        const persisted = await navigator.storage?.persist?.();
        console.log(`[FileSystem] Storage persistence ${persisted ? 'granted' : 'denied'}`);
      } catch (e) {
        console.warn('[FileSystem] Error checking storage persistence:', e);
      }

      if (fileExplorer) {
        fileExplorer.innerHTML = '<div class="loading">Setting up workspace...</div>';
      }

      await this.storeDirectoryHandle(dirHandle);

      try {
        const persistStatus = await navigator.storage.persist();
        console.log('[FileSystem] Storage persistence granted:', persistStatus);
        if (!persistStatus) {
          console.warn('[FileSystem] Storage persistence was not granted. The browser may clear stored data.');
        }
      } catch (e) {
        console.warn('[FileSystem] Could not request storage persistence:', e);
      }

      try {
        this.projectsRootHandle = dirHandle;
        await this.showProjectsScreen(dirHandle);
        this.showToast(`Projects folder set: ${dirHandle.name}`, 'success');
        return true;
      } catch (loadError) {
        console.error('[FileSystem] Error showing projects screen:', loadError);
        this.showToast('Error showing projects. Please try again.', 'error');
        throw new Error('Could not show projects');
      }

    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'SecurityError') {
        console.log('[FileSystem] User cancelled directory access');
        this.showToast('Access to folder was cancelled', 'warning');
      } else {
        console.error('[FileSystem] Error requesting directory access:', error);
        this.showToast('Could not access folder. Please try again.', 'error');
      }
      return false;
    }
  };

  ide.clearStoredDirectoryHandle = async function clearStoredDirectoryHandle() {
    try {
      const db = await this.openIDB();
      const tx = db.transaction('handles', 'readwrite');
      const store = tx.objectStore('handles');
      await new Promise((resolve, reject) => {
        const request = store.delete('storage');
        request.onsuccess = resolve;
        request.onerror = () => reject(request.error);
      });

      sessionStorage.removeItem('directoryHandleName');
      try {
        localStorage.removeItem('directoryHandle');
      } catch (e) {
        console.warn('[FileSystem] Error clearing directory reference from localStorage:', e);
      }
      window._tempDirectoryHandle = null;
      this.fileSystem = null;

      console.log('[FileSystem] Cleared all stored directory handles');
      return true;
    } catch (error) {
      console.error('[FileSystem] Error clearing stored directory handle:', error);
      return false;
    }
  };

  ide.verifyDirectoryHandle = async function verifyDirectoryHandle(handle) {
    if (!handle) return false;

    try {
      const permission = await handle.queryPermission({ mode: 'readwrite' });

      if (permission === 'granted') {
        try {
          await handle.entries().next();
          return true;
        } catch (e) {
          console.error('[FileSystem] Error reading directory:', e);
          return false;
        }
      }

      console.warn(`[FileSystem] Permission not granted (${permission})`);
      return false;

    } catch (e) {
      console.error('[FileSystem] Error verifying directory handle:', e);
      return false;
    }
  };

  ide.initializeFileSystem = async function initializeFileSystem() {
    const log = (message, type = 'info') => {
      const logMessage = `[FileSystem] [${type.toUpperCase()}] ${message}`;
      console.log(logMessage);

      if (window.progressCallback) {
        window.progressCallback({
          progress: 0,
          text: message
        });
      }
    };

    try {
      log('Starting file system initialization');

      const stored = await this.getStoredDirectoryHandle();
      if (stored) {
        log('Found stored directory handle, verifying...');
        const permission = await stored.queryPermission({ mode: 'readwrite' });
        if (permission === 'granted') {
          log('Stored handle is valid and has permission');
          this.fileSystem = stored;
          this.projectsRootHandle = stored;
          await this.showProjectsScreen(stored);
          return true;
        }

        log(`Stored handle found but permission = ${permission}. Rendering reconnect UI.`, 'warn');
        this.showReconnectUI(stored);
        return false;
      }

      log('No stored handle found; awaiting user gesture to select a folder');

      this.showFileSystemAccessUI();
      return false;

    } catch (error) {
      const errorMessage = `File system initialization failed: ${error.message}`;
      console.error(errorMessage, error);
      this.showToast('Error accessing file system', 'error');
      return false;
    }
  };

  ide.loadDirectoryContents = async function loadDirectoryContents(directory) {
    const fileExplorer = document.getElementById('file-explorer');
    if (!fileExplorer) return;

    fileExplorer.innerHTML = `
      <div class="file-explorer-loading">Loading directory contents...</div>
    `;

    try {
      console.log('Loading directory contents:', directory.name || 'root');

      const permission = await directory.queryPermission({ mode: 'read' });
      if (permission !== 'granted') {
        const newPermission = await directory.requestPermission({ mode: 'read' });
        if (newPermission !== 'granted') throw new Error('Permission denied to read directory');
      }

      const INDENT_PX = 18;

      const setSelectedRow = (rowEl) => {
        try {
          document.querySelectorAll('#file-explorer .tree-row.selected')
            .forEach(n => n.classList.remove('selected'));
          rowEl?.classList.add('selected');
        } catch {}
      };

      const createFolderNode = (name, dirHandle, expanded = false, isRoot = false, depth = 0) => {
        const li = document.createElement('li');
        li.className = `tree-item folder ${expanded ? 'expanded' : 'collapsed'} ${isRoot ? 'root-folder' : ''}`;
        li.style.setProperty('--indent', `${depth * INDENT_PX}px`);

        const row = document.createElement('div');
        row.className = 'tree-row';
        const caretGlyph = expanded ? 'expand_more' : 'chevron_right';
        const folderGlyph = expanded ? 'folder_open' : 'folder';
        row.innerHTML = `
          <span class="caret msr material-symbols-rounded">${caretGlyph}</span>
          <span class="fi msr material-symbols-rounded">${folderGlyph}</span>
          <span class="file-name">${name}</span>
        `;
        li.appendChild(row);

        const children = document.createElement('ul');
        children.className = 'tree-children';
        if (!expanded) children.style.display = 'none';
        li.appendChild(children);

        const loadChildren = async () => {
          if (li.dataset.loaded === 'true') return;
          const subEntries = [];
          for await (const e of dirHandle.values()) subEntries.push(e);
          const filtered = subEntries.filter(e => !(e.name && e.name.startsWith('.')));
          filtered.sort((a,b) => (a.kind === b.kind) ? a.name.localeCompare(b.name) : (a.kind === 'directory' ? -1 : 1));

          const nodes = await Promise.all(filtered.map(async (e) => {
            if (e.kind === 'directory') {
              return createFolderNode(e.name, e, false, false, depth + 1);
            } else {
              return await createFileNode(e.name, e, depth + 1);
            }
          }));

          nodes.forEach(node => children.appendChild(node));
          li.dataset.loaded = 'true';
        };

        row.addEventListener('click', async (e) => {
          e.stopPropagation();
          setSelectedRow(row);
          const willExpand = li.classList.contains('collapsed');
          li.classList.toggle('collapsed', !willExpand);
          li.classList.toggle('expanded', willExpand);
          const caretEl = row.querySelector('.caret.msr');
          if (caretEl) caretEl.textContent = willExpand ? 'expand_more' : 'chevron_right';
          const folderEl = row.querySelector('.fi.msr');
          if (folderEl) folderEl.textContent = willExpand ? 'folder_open' : 'folder';
          if (willExpand) {
            await loadChildren();
            children.style.display = '';
          } else {
            children.style.display = 'none';
          }
        });

        if (expanded) loadChildren();
        return li;
      };

      const createFileNode = async (name, fileHandle, depth = 0) => {
        const li = document.createElement('li');
        li.className = 'tree-item file';
        li.style.setProperty('--indent', `${depth * INDENT_PX}px`);
        const ext = (name.split('.').pop() || '').toLowerCase();
        const iconMap = {
          'md': 'markdown',
          'markdown': 'markdown',
          'html': 'html',
          'htm': 'html',
          'css': 'css',
          'scss': 'css',
          'sass': 'css',
          'less': 'css',
          'js': 'javascript',
          'mjs': 'javascript',
          'cjs': 'javascript',
          'ts': 'javascript',
          'jsx': 'javascript',
          'tsx': 'javascript',
          'json': 'data_object',
          'yaml': 'data_object',
          'yml': 'data_object',
          'xml': 'rss_feed',
          'csv': 'table_chart',
          'xls': 'table_chart',
          'xlsx': 'table_chart',
          'ods': 'table_chart',
          'svg': 'activity_zone',
          'png': 'imagesmode',
          'jpg': 'imagesmode',
          'jpeg': 'imagesmode',
          'gif': 'imagesmode',
          'webp': 'imagesmode',
          'bmp': 'imagesmode',
          'ico': 'imagesmode',
          'tiff': 'imagesmode',
          'tif': 'imagesmode',
          'heic': 'imagesmode',
          'heif': 'imagesmode',
          'pdf': 'picture_as_pdf',
          'doc': 'description',
          'docx': 'description',
          'odt': 'description',
          'rtf': 'description',
          'txt': 'draft',
          'zip': 'folder_zip',
          'tar': 'folder_zip',
          'gz': 'folder_zip',
          '7z': 'folder_zip',
          'rar': 'folder_zip',
          'env': 'tune',
          'gitignore': 'code',
          'gitattributes': 'code',
          'gitmodules': 'code',
          'editorconfig': 'settings',
          'babelrc': 'settings',
          'eslintrc': 'settings',
          'prettierrc': 'settings'
        };

        let icon = iconMap[ext] || 'draft';

        if (ext === 'txt') {
          try {
            const file = await fileHandle.getFile();
            const content = await file.text();
            if (content.trim() !== '') {
              icon = 'description';
            }
          } catch (e) {
            console.error('Error checking file content:', e);
          }
        }

        li.innerHTML = `
          <div class="tree-row">
            <span class="spacer"></span>
            <span class="fi ${ext} msr material-symbols-rounded">${icon}</span>
            <span class="file-name">${name}</span>
          </div>
        `;

        let clickTimeout = null;

        li.addEventListener('click', (e) => {
          e.stopPropagation();
          const row = li.querySelector('.tree-row');
          setSelectedRow(row);
          if (clickTimeout) clearTimeout(clickTimeout);
          clickTimeout = setTimeout(async () => {
            clickTimeout = null;
            await this.openFileInPreview(fileHandle, name);
          }, 180);
        });

        li.addEventListener('dblclick', async (e) => {
          e.stopPropagation();
          if (clickTimeout) {
            clearTimeout(clickTimeout);
            clickTimeout = null;
          }
          const row = li.querySelector('.tree-row');
          setSelectedRow(row);
          await this.openFileInPreview(fileHandle, name);
          await this.openFilePermanent(fileHandle, name);
        });
        return li;
      };

      fileExplorer.innerHTML = '';
      const tree = document.createElement('ul');
      tree.className = 'file-tree';
      const root = createFolderNode(directory.name || 'root', directory, true, true, 0);
      tree.appendChild(root);
      fileExplorer.appendChild(tree);

    } catch (error) {
      console.error('Error loading directory contents:', error);
      fileExplorer.innerHTML = `
        <div class="file-explorer-error">
          <p>Error loading directory: ${error.message}</p>
          <button id="retry-load-directory" class="retry-button">Retry</button>
        </div>
      `;
      const retryButton = document.getElementById('retry-load-directory');
      if (retryButton) retryButton.addEventListener('click', () => this.loadDirectoryContents(directory));
      this.showToast(`Error: ${error.message}`, 'error');
    }
  };
}
