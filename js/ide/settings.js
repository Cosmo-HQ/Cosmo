// Settings UI utilities for CosmoIDE
// This module attaches settings-related methods onto an existing CosmoIDE instance.

export function attachSettingsMethods(ide) {
  ide.initSettingsUI = function initSettingsUI() {
    try {
      const settingsButton = document.getElementById('settings-btn');
      const settingsModal = document.getElementById('settings-modal');
      const closeButton = document.getElementById('close-settings');

      if (!settingsButton || !settingsModal) {
        console.warn('Settings UI elements not found');
        return;
      }

      // Open settings modal when the gear icon is clicked
      settingsButton.addEventListener('click', () => {
        settingsModal.classList.add('active');
        document.body.style.overflow = 'hidden';
      });

      // Close button inside the modal
      if (closeButton) {
        closeButton.addEventListener('click', () => {
          settingsModal.classList.remove('active');
          document.body.style.overflow = '';
        });
      }
    } catch (error) {
      console.warn('Could not initialize settings:', error);
    }
  };

  ide.toggleSettings = function toggleSettings() {
    const settingsModal = document.getElementById('settings-modal');
    if (!settingsModal) return;
    const willOpen = !settingsModal.classList.contains('active');
    settingsModal.classList.toggle('active', willOpen);
    document.body.style.overflow = willOpen ? 'hidden' : '';
  };
}
