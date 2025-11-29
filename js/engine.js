// engine.js - WebLLM Engine Management

import * as webllm from "https://esm.run/@mlc-ai/web-llm";

// ============================================================================
// ENGINE STATE
// ============================================================================

let selectedModel = localStorage.getItem('model') || "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
let engine = null;
let isInitialized = false;
let initializationPromise = null;
let isAiResponding = false;
let queuedInitialMessage = null;

// ============================================================================
// SETTINGS MANAGEMENT
// ============================================================================

export function getModelSettings() {
  return {
    model: localStorage.getItem('model') || "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    temperature: parseFloat(localStorage.getItem('temperature')) || 0.7,
    topP: parseFloat(localStorage.getItem('topP')) || 0.9,
    maxTokens: parseInt(localStorage.getItem('maxTokens')) || 2048
  };
}

export function updateModelSettings(newSettings) {
  if (newSettings.model && newSettings.model !== selectedModel) {
    selectedModel = newSettings.model;
    localStorage.setItem('model', newSettings.model);
    // Reset initialization to reload with new model
    isInitialized = false;
    if (engine) {
      engine.unload();
      engine = null;
    }
    initializationPromise = null;
  }
  
  if (newSettings.temperature !== undefined) {
    localStorage.setItem('temperature', newSettings.temperature.toString());
  }
  if (newSettings.topP !== undefined) {
    localStorage.setItem('topP', newSettings.topP.toString());
  }
  if (newSettings.maxTokens !== undefined) {
    localStorage.setItem('maxTokens', newSettings.maxTokens.toString());
  }
}

// Export state getters
export function getEngine() { return engine; }
export function isEngineInitialized() { return isInitialized; }
export function getAiResponding() { return isAiResponding; }

// ============================================================================
// INITIALIZATION & WELCOME DIALOG
// ============================================================================

function isFirstTimeUser() {
  return !localStorage.getItem('cosmo-initialized');
}

function markInitialized() {
  localStorage.setItem('cosmo-initialized', 'true');
}

function showWelcomeDialog() {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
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
    
    const dialog = document.createElement('div');
    dialog.style.cssText = `
      background: #1e1e1e;
      border-radius: 8px;
      padding: 2rem;
      color: #fff;
      max-width: 500px;
      width: 90%;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    `;
    
    dialog.innerHTML = `
      <h2 style="margin-top: 0;">Welcome to Cosmo IDE</h2>
      <p>A private and powerful AI coding assistant that runs locally in your browser.</p>
      <p>You are about to load an AI model, which will be cached and reused when you revisit the page.</p>
      
      <div style="margin: 1.5rem 0; padding: 1rem; background: rgba(255, 255, 255, 0.05); border-radius: 4px;">
        <div style="display: flex; align-items: center; margin-bottom: 0.5rem;">
          <span class="material-symbols-rounded" style="margin-right: 0.5rem;">hard_drive</span>
          <span>Model size: ~300MB (downloaded once and cached)</span>
        </div>
        <div style="display: flex; align-items: center;">
          <span class="material-symbols-rounded" style="margin-right: 0.5rem;">security</span>
          <span>Everything runs locally in your browser - your code stays private</span>
        </div>
      </div>
      
      <div style="display: flex; justify-content: flex-end; gap: 0.75rem; margin-top: 1.5rem;">
        <button id="cancel-btn" style="
          padding: 0.5rem 1rem;
          background: transparent;
          color: #fff;
          border: 1px solid #555;
          border-radius: 4px;
          cursor: pointer;
        ">
          Cancel
        </button>
        <button id="start-btn" style="
          padding: 0.5rem 1.5rem;
          background: #0e639c;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
        ">
          Start Setup
        </button>
      </div>
    `;
    
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    
    document.getElementById('start-btn').onclick = () => {
      document.body.removeChild(overlay);
      markInitialized();
      resolve(true);
    };
    
    document.getElementById('cancel-btn').onclick = () => {
      document.body.removeChild(overlay);
      resolve(false);
    };
  });
}

// ============================================================================
// PROGRESS UI
// ============================================================================

function createProgressUI(container) {
  const progress = document.createElement('div');
  progress.id = 'model-loading-screen';
  progress.style.cssText = `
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
    z-index: 1000;
    color: #fff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
  `;
  
  progress.innerHTML = `
    <div style="text-align: center; max-width: 600px; width: 90%;">
      <h2 style="margin-top: 0; color: #4CAF50;">Loading AI Model</h2>
      <p id="model-loading-desc" style="margin-bottom: 2rem;">Preparing AI model for first use...</p>
      
      <div style="background: rgba(255, 255, 255, 0.05); border-radius: 8px; padding: 1.5rem; margin-bottom: 1.5rem;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem; font-size: 0.9em;">
          <span id="progress-status">Initializing model...</span>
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
          <div id="progress-details">Initializing model cache...</div>
        </div>
      </div>
      
      <div style="font-size: 0.9em; color: #aaa; margin-top: 1rem;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
          <span>Model:</span>
          <span id="model-name">${selectedModel}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Status:</span>
          <span id="model-status">Initializing...</span>
        </div>
      </div>
    </div>
  `;
  
  // Add to document body instead of container to ensure it's always visible
  document.body.appendChild(progress);
  
  return {
    element: progress,
    status: progress.querySelector('#progress-status'),
    percentage: progress.querySelector('#progress-percentage'),
    bar: progress.querySelector('#progress-bar'),
    phase: progress.querySelector('#progress-phase'),
    details: progress.querySelector('#progress-details'),
    speed: progress.querySelector('#progress-speed'),
    modelStatus: progress.querySelector('#model-status'),
    modelName: progress.querySelector('#model-name'),
    description: progress.querySelector('#model-loading-desc')
  };
}

function updateProgress(progress, status, percentage, phase = '', details = '') {
  if (!progress) return;
  
  const now = Date.now();
  
  // Update status and percentage
  if (status) progress.status.textContent = status;
  if (percentage !== undefined) {
    progress.percentage.textContent = `${Math.round(percentage)}%`;
    progress.bar.style.width = `${percentage}%`;
  }
  
  // Update phase with timestamp
  if (phase) {
    const timeStr = new Date().toLocaleTimeString();
    progress.phase.textContent = `${phase} • ${timeStr}`;
  }
  
  // Update details with history
  if (details) {
    const detailLine = `[${new Date().toLocaleTimeString()}] ${details}`;
    progress.details.textContent = detailLine + '\n' + progress.details.textContent;
    
    // Limit the number of lines to prevent memory issues
    const lines = progress.details.textContent.split('\n');
    if (lines.length > 10) {
      progress.details.textContent = lines.slice(0, 10).join('\n');
    }
  }
  
  // Update model status based on progress
  if (percentage !== undefined) {
    if (percentage < 10) progress.modelStatus.textContent = 'Starting...';
    else if (percentage < 50) progress.modelStatus.textContent = 'Loading model...';
    else if (percentage < 90) progress.modelStatus.textContent = 'Initializing AI...';
    else progress.modelStatus.textContent = 'Almost ready...';
  }
  
  // Update description based on phase
  if (phase) {
    if (phase.includes('cache') || phase.includes('fetch')) {
      progress.description.textContent = 'Downloading model weights... (This only happens once)';
    } else if (phase.includes('load') || phase.includes('model')) {
      progress.description.textContent = 'Loading model into memory...';
    } else if (phase.includes('gpu') || phase.includes('shader')) {
      progress.description.textContent = 'Initializing GPU acceleration...';
    }
  }
  
  // Update speed/duration if we have enough data
  if (progress.lastUpdate && percentage > progress.lastPercentage) {
    const timeDiff = (now - progress.lastUpdate) / 1000; // in seconds
    const progressDiff = percentage - progress.lastPercentage;
    if (timeDiff > 0 && progressDiff > 0) {
      const speed = Math.round(progressDiff / timeDiff);
      progress.speed.textContent = `${speed}%/s`;
    }
  }
  
  // Store current values for next update
  progress.lastUpdate = now;
  if (percentage !== undefined) progress.lastPercentage = percentage;
}

// ============================================================================
// ENGINE INITIALIZATION
// ============================================================================

export async function initializeChatEngine() {
  if (isInitialized) return true;
  if (initializationPromise) return initializationPromise;
  
  const container = document.querySelector('#ai-panel');
  if (!container) {
    console.error('AI panel container not found');
    return false;
  }
  
  initializationPromise = (async () => {
    let progress = null;
    
    try {
      // Show welcome dialog for first-time users
      if (isFirstTimeUser()) {
        const shouldProceed = await showWelcomeDialog();
        if (!shouldProceed) {
          initializationPromise = null;
          return false;
        }
      }
      
      // Create progress UI
      progress = createProgressUI(container);
      
      // Initialize the engine
      engine = new webllm.MLCEngine();
      
      let lastPhase = '';
      let lastPercentage = 0;
      
      // Set up progress callback
      engine.setInitProgressCallback((report) => {
        console.log("Initializing WebLLM:", report);
        
        const isCachePhase = report.text.toLowerCase().includes('cache');
        const isLoadPhase = report.text.toLowerCase().includes('load');
        const isGPUPhase = report.text.toLowerCase().includes('gpu') || report.text.toLowerCase().includes('shader');
        
        let phase = 'init';
        if (isCachePhase) phase = 'cache';
        else if (isLoadPhase) phase = 'load';
        else if (isGPUPhase) phase = 'gpu';
        
        const percentage = Math.round(report.progress * 100);
        
        // Extract meaningful status text
        let statusText = report.text;
        if (isCachePhase) {
          // Format cache progress more readably
          const cacheMatch = report.text.match(/(\d+MB).*?(\d+%)/);
          if (cacheMatch) {
            statusText = `Downloading model weights: ${cacheMatch[1]} (${cacheMatch[2]})`;
          }
        } else if (isLoadPhase) {
          statusText = report.text.replace('Loading model from cache[', 'Loading model part ');
        }
        
        // Always update for important phases or significant progress
        const shouldUpdate = isCachePhase || isLoadPhase || isGPUPhase || 
                           percentage > lastPercentage + 1 || 
                           phase !== lastPhase || 
                           percentage === 100 ||
                           percentage === 0;
        
        if (shouldUpdate) {
          updateProgress(
            progress,
            statusText,
            percentage,
            isCachePhase ? 'Downloading model...' : 
            isLoadPhase ? 'Loading model...' :
            isGPUPhase ? 'Initializing GPU...' : 'Initializing...',
            report.text
          );
          lastPhase = phase;
          lastPercentage = percentage;
        }
        if (window.progressCallback) {
          window.progressCallback({
            progress: report.progress,
            text: report.text,
            timeElapsed: report.timeElapsed
          });
        }
      });
      
      // Load the model
      await engine.reload(selectedModel, { progress_callback: engine.getInitProgressCallback() });
      
      // Mark as initialized
      isInitialized = true;
      
      // Finalize progress
      updateProgress(progress, 'Ready!', 100, 'Initialization complete');
      
      // Clean up progress UI after a delay
      if (progress && progress.element && progress.element.parentNode) {
        progress.element.style.transition = 'opacity 0.5s ease';
        progress.element.style.opacity = '0';
        setTimeout(() => {
          if (progress.element && progress.element.parentNode) {
            progress.element.remove();
          }
        }, 500);
      }
      
      // Process any queued messages
      if (queuedInitialMessage) {
        const { userMessage, chatMessages, onUpdate, onFinish, onError } = queuedInitialMessage;
        queuedInitialMessage = null;
        return generateChatResponse(userMessage, chatMessages, onUpdate, onFinish, onError);
      }
      
      return true;
    } catch (error) {
      console.error("Failed to initialize WebLLM:", error);
      
      // Show error in progress UI if possible
      if (progress) {
        updateProgress(progress, `Error: ${error.message}`, 0, 'Initialization failed');
        progress.element.style.borderLeft = '3px solid #ff6b6b';
      }
      
      throw error;
      
    } finally {
      initializationPromise = null;
    }
  })();
  
  return initializationPromise;
}

// ============================================================================
// CHAT GENERATION
// ============================================================================

export async function generateChatResponse(userMessage, chatMessages, onUpdate, onFinish, onError) {
  if (!isInitialized) {
    // Queue the message if the engine isn't ready
    queuedInitialMessage = { userMessage, chatMessages, onUpdate, onFinish, onError };
    return;
  }
  
  try {
    isAiResponding = true;
    
    // Prepare the chat history
    const messages = chatMessages.map(msg => ({
      role: msg.role,
      content: msg.content
    }));
    
    // Add the new user message
    messages.push({
      role: 'user',
      content: userMessage
    });
    
    // Generate response
    let fullResponse = '';
    
    const response = await engine.chat.completions.create({
      messages,
      stream: true,
      ...getModelSettings()
    });
    
    // Stream the response
    for await (const chunk of response) {
      if (chunk.choices[0]?.delta?.content) {
        fullResponse += chunk.choices[0].delta.content;
        if (onUpdate) onUpdate(fullResponse);
      }
    }
    
    if (onFinish) onFinish(fullResponse);
    
  } catch (error) {
    console.error("Error generating chat response:", error);
    if (onError) onError(error);
  } finally {
    isAiResponding = false;
  }
}
