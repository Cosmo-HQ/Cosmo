// Initialization and setup wizard utilities for CosmoIDE
// This module attaches init-related methods onto an existing CosmoIDE instance.

export function attachInitMethods(ide) {
  // Setup wizard for first-time users
  ide.runSetupWizard = async function runSetupWizard() {
    // Create a modal for the setup wizard
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.8);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 10000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
    `;
    
    // Create the wizard content
    const wizard = document.createElement('div');
    wizard.style.cssText = `
      background: #1e1e1e;
      border-radius: 8px;
      width: 500px;
      max-width: 90%;
      max-height: 90%;
      overflow: auto;
      padding: 2rem;
      color: #fff;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    `;
    
    // Add steps to the wizard
    const steps = [
      {
        title: 'Welcome to Cosmo',
        content: 'Thank you for installing Cosmo! This setup will guide you through the initial configuration.\n\nYou will need to:\n1. Download the AI model (one-time, ~300MB)\n2. Grant file system access (optional, but recommended)',
        button: 'Get Started',
        action: () => Promise.resolve(true)
      },
      {
        title: 'Downloading AI Model',
        content: 'Downloading AI model to your browser cache. This may take a few minutes depending on your connection. This only happens once.\n\nThe model will be stored in your browser\'s cache for faster loading next time.',
        button: 'Download',
        action: async () => {
          try {
            const success = await this.initializeAIModel();
            if (success) {
              return true;
            }
            return false;
          } catch (error) {
            console.error('Error initializing AI model:', error);
            return false;
          }
        }
      },
      {
        title: 'Loading AI Model',
        content: 'Loading the AI model from cache...',
        button: 'Continue',
        action: async () => {
          try {
            // The model should already be loaded from initializeAIModel
            // Just verify it's loaded
            if (this.aiModelInitialized) {
              return true;
            }
            return false;
          } catch (error) {
            console.error('Error loading AI model:', error);
            return false;
          }
        }
      },
      {
        title: 'File System Access',
        content: 'For the best experience, Cosmo needs access to your file system to save and load files.\n\nYou can choose to allow access now or later in settings.\n\nClick "Grant Access" to select a folder to work with.',
        button: 'Grant Access',
        action: async () => {
          try {
            const success = await this.requestAccess();
            return true; // Continue even if user denies access
          } catch (error) {
            console.error('Error requesting file system access:', error);
            return true; // Continue even if there's an error
          }
        }
      },
      {
        title: 'Setup Complete!',
        content: 'Cosmo is ready to use!\n\nYou can now:\n• Write and edit code\n• Use the AI assistant\n• Save and load files (if access was granted)\n\nYou can change these settings anytime in the settings panel.',
        button: 'Start Coding',
        action: () => {
          // Mark setup as complete
          localStorage.setItem('cosmo_first_run', 'false');
          return Promise.resolve(true);
        }
      }
    ];
    
    let currentStep = 0;
    
    const renderStep = () => {
      const step = steps[currentStep];
      
      wizard.innerHTML = `
        <h2 style="margin-top: 0;">${step.title}</h2>
        <p>${step.content}</p>
        <div id="setup-progress" style="margin: 20px 0; display: none;">
          <div style="height: 4px; background: #333; border-radius: 2px; margin-bottom: 10px; overflow: hidden;">
            <div id="progress-bar" style="height: 100%; width: 0%; background: #4CAF50; transition: width 0.3s;"></div>
          </div>
          <p id="setup-status">Initializing...</p>
        </div>
        <div style="display: flex; justify-content: flex-end; margin-top: 30px;">
          <button id="setup-next" style="
            padding: 8px 16px;
            background: #0e639c;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 1em;
          ">
            ${step.button}
          </button>
        </div>
      `;
      
      const nextButton = wizard.querySelector('#setup-next');
      nextButton.addEventListener('click', async () => {
        nextButton.disabled = true;
        nextButton.textContent = 'Working...';
        
        // Show progress UI for relevant steps (kept for potential future use)
        const progressUI = wizard.querySelector('#setup-progress');
        if (false) {
          progressUI.style.display = 'block';
        }
        
        try {
          const success = await step.action();
          if (success) {
            currentStep++;
            if (currentStep < steps.length) {
              renderStep();
            } else {
              // Setup complete
              modal.remove();
            }
          } else {
            nextButton.disabled = false;
            nextButton.textContent = step.button;
            alert('Failed to complete this step. Please try again.');
          }
        } catch (error) {
          console.error('Error in setup step:', error);
          nextButton.disabled = false;
          nextButton.textContent = step.button;
          alert(`An error occurred: ${error.message}`);
        }
      });
    };
    
    modal.appendChild(wizard);
    document.body.appendChild(modal);
    
    renderStep();
  };
}
