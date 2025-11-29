// Application bootstrap for Cosmo IDE
// Responsible for wiring the page shell to the CosmoIDE instance.

import CosmoIDE from './ide.js';

// Check for first-time setup
const isFirstRun = !localStorage.getItem('cosmo_initialized');

// Show loading state when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
  const loadingScreen = document.createElement('div');
  loadingScreen.id = 'app-loading-screen';
  loadingScreen.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: #1e1e1e;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    z-index: 10000;
    color: #fff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
  `;
  
  loadingScreen.innerHTML = `
    <div style="text-align: center; max-width: 600px; width: 90%;">
      <h2 style="margin-top: 0; color: #4CAF50;">${isFirstRun ? 'Welcome to Cosmo' : 'Loading Cosmo'}</h2>
      <p id="loading-description" style="margin-bottom: 2rem;">${isFirstRun ? 'Preparing your environment...' : 'Loading AI model...'}</p>
      
      <div style="background: rgba(255, 255, 255, 0.05); border-radius: 8px; padding: 1.5rem; margin-bottom: 1.5rem;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem; font-size: 0.9em;">
          <span id="progress-status">Initializing...</span>
          <span id="progress-percentage">0%</span>
        </div>
        <div style="height: 8px; background: rgba(255, 255, 255, 0.1); border-radius: 4px; overflow: hidden; margin-bottom: 0.5rem;">
          <div id="progress-bar" style="height: 100%; width: 0%; background: #4CAF50; transition: width 0.3s ease-out;"></div>
        </div>
        
        <div style="display: flex; justify-content: space-between; font-size: 0.8em; color: #aaa; margin-bottom: 1rem;">
          <div id="progress-phase">Starting...</div>
          <div id="progress-speed"></div>
        </div>
        
        <div style="background: rgba(0, 0, 0, 0.2); border-radius: 4px; padding: 0.75rem; font-family: monospace; font-size: 0.85em; white-space: pre-wrap; overflow: auto; max-height: 100px;">
          <div id="progress-details">${isFirstRun ? 'Starting first-time setup...' : 'Loading application...'}</div>
        </div>
      </div>
      
      <div style="font-size: 0.9em; color: #aaa; margin-top: 1rem;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
          <span>Model:</span>
          <span id="model-name">${localStorage.getItem('model') || 'gemma-2-2b-it-q4f32_1-MLC'}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Status:</span>
          <span id="model-status">Initializing...</span>
        </div>
      </div>
    </div>
  `;
  
  document.body.appendChild(loadingScreen);
  
  const progress = {
    element: loadingScreen,
    status: loadingScreen.querySelector('#progress-status'),
    percentage: loadingScreen.querySelector('#progress-percentage'),
    bar: loadingScreen.querySelector('#progress-bar'),
    phase: loadingScreen.querySelector('#progress-phase'),
    details: loadingScreen.querySelector('#progress-details'),
    speed: loadingScreen.querySelector('#progress-speed'),
    modelStatus: loadingScreen.querySelector('#model-status'),
    description: loadingScreen.querySelector('#loading-description'),
    lastUpdate: Date.now(),
    lastPercentage: 0
  };
  
  const updateProgress = (percent, message) => {
    const now = Date.now();
    percent = Math.max(0, Math.min(100, percent));
    
    if (progress.status) progress.status.textContent = message || 'Loading...';
    if (progress.percentage) progress.percentage.textContent = `${Math.round(percent)}%`;
    if (progress.bar) progress.bar.style.width = `${percent}%`;
    
    if (progress.details && message) {
      const detailLine = `[${new Date().toLocaleTimeString()}] ${message}`;
      progress.details.textContent = detailLine + '\n' + progress.details.textContent;
      const lines = progress.details.textContent.split('\n');
      if (lines.length > 10) {
        progress.details.textContent = lines.slice(0, 10).join('\n');
      }
    }
    
    if (progress.lastUpdate && percent > progress.lastPercentage) {
      const timeDiff = (now - progress.lastUpdate) / 1000;
      const progressDiff = percent - progress.lastPercentage;
      if (timeDiff > 0 && progressDiff > 0 && progress.speed) {
        const speed = Math.round(progressDiff / timeDiff);
        progress.speed.textContent = `${speed}%/s`;
      }
    }
    
    progress.lastUpdate = now;
    progress.lastPercentage = percent;
  };
  
  const finishLoadingScreen = (finalMessage) => {
    updateProgress(100, finalMessage || 'Ready!');
    loadingScreen.style.transition = 'opacity 0.5s ease';
    loadingScreen.style.opacity = '0';
    setTimeout(() => {
      if (loadingScreen.parentNode) {
        loadingScreen.remove();
      }
    }, 500);
  };
  
  const initApp = async () => {
    try {
      updateProgress(10, 'Loading UI components...');

      updateProgress(30, 'Initializing Cosmo IDE...');
      
      // Initialize the IDE
      window.cosmo = new CosmoIDE();
      window.cosmo.initMenuBar();
      window.cosmo.initAiPanel();
      
      updateProgress(45, 'Initializing UI components...');
      
      // Initialize settings UI and toolbar via CosmoIDE helpers
      window.cosmo.initSettingsUI?.();
      window.cosmo.initToolbar?.();
      window.cosmo.initTerminalUI?.();

      // Always check workspace access (works on first and subsequent visits)
      updateProgress(55, 'Checking workspace access...');
      try {
        await window.cosmo.initializeFileSystem();
      } catch (e) {
        console.warn('File system init error (non-fatal):', e);
      }
      
      // If first run, show setup wizard (which will handle AI model download/loading)
      if (isFirstRun) {
        updateProgress(60, 'Running first-time setup...');
        await window.cosmo.runSetupWizard();
        localStorage.setItem('cosmo_initialized', 'true');
        finishLoadingScreen('Ready!');
      } else {
        // On subsequent runs, initialize the AI model directly (it should be cached)
        updateProgress(70, 'Loading AI model...');
        try {
          await window.cosmo.initializeAIModel();
          finishLoadingScreen('Ready!');
        } catch (error) {
          console.error('Failed to initialize AI model:', error);
          updateProgress(100, 'Failed to load AI model');
          
          const errorDiv = document.createElement('div');
          errorDiv.style.color = '#ff6b6b';
          errorDiv.style.marginTop = '1rem';
          errorDiv.textContent = `Error: ${error.message || 'Failed to load AI model'}`;
          
          const retryButton = document.createElement('button');
          retryButton.textContent = 'Retry';
          retryButton.style.marginTop = '1rem';
          retryButton.style.padding = '0.5rem 1.5rem';
          retryButton.style.background = '#4CAF50';
          retryButton.style.color = 'white';
          retryButton.style.border = 'none';
          retryButton.style.borderRadius = '4px';
          retryButton.style.cursor = 'pointer';
          retryButton.onclick = () => window.location.reload();
          
          progress.details.parentNode.appendChild(errorDiv);
          progress.details.parentNode.appendChild(retryButton);
        }
      }
    } catch (error) {
      console.error('Error initializing application:', error);
      loadingScreen.innerHTML = `
        <div style="text-align: center; padding: 20px; color: #ff6b6b;">
          <h2>Error Initializing Cosmo</h2>
          <p>${error.message || 'An unknown error occurred'}</p>
          <button onclick="window.location.reload()" style="
            margin-top: 20px;
            padding: 10px 20px;
            background: #ff6b6b;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
          ">
            Retry
          </button>
          <p style="margin-top: 20px; font-size: 0.9em; color: #aaa;">
            Check the browser console for more details
          </p>
        </div>
      `;
    }
  };
  
  initApp();
});
