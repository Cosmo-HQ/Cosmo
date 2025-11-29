// AI panel and model management utilities for CosmoIDE
// This module attaches AI-related methods onto an existing CosmoIDE instance.

import { runChatTurn } from '../aiService.js';

export function attachAiMethods(ide) {
  ide.initAiPanel = function initAiPanel() {
    try {
      const input = document.getElementById('ai-chat-input');
      const sendBtn = document.getElementById('send-message-btn');
      const chat = document.getElementById('ai-chat');
      const panel = document.getElementById('ai-panel');
      if (!input || !sendBtn || !chat || !panel) {
        console.warn('[AI] AI panel elements not found');
        return;
      }

      const sendCurrentInput = async () => {
        const text = input.value.trim();
        if (!text || this.aiStreaming) return;
        input.value = '';
        await this.sendAiPrompt(text);
      };

      sendBtn.addEventListener('click', (e) => {
        e.preventDefault();
        sendCurrentInput();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendCurrentInput();
        }
      });
    } catch (error) {
      console.warn('[AI] Failed to init AI panel:', error);
    }
  };

  ide._appendAiMessage = function _appendAiMessage(role, text) {
    const chat = document.getElementById('ai-chat');
    if (!chat) return null;
    const msg = document.createElement('div');
    msg.className = `chat-message ${role}`;
    const content = document.createElement('div');
    content.className = 'message-content';
    content.textContent = text;
    msg.appendChild(content);
    chat.appendChild(msg);
    this._scrollAiChatToBottom();
    return content;
  };

  ide._scrollAiChatToBottom = function _scrollAiChatToBottom() {
    const chat = document.getElementById('ai-chat');
    if (chat) {
      chat.scrollTop = chat.scrollHeight;
    }
  };

  ide.sendAiPrompt = async function sendAiPrompt(prompt) {
    const trimmed = (prompt || '').trim();
    if (!trimmed) return;

    const chat = document.getElementById('ai-chat');
    if (!chat) {
      console.warn('[AI] Chat container not found');
      return;
    }

    if (!Array.isArray(this.aiConversation)) {
      this.aiConversation = [];
    }

    const history = this.aiConversation.slice();
    this.aiConversation.push({ role: 'user', content: trimmed });

    this._appendAiMessage('user', trimmed);
    const assistantContentEl = this._appendAiMessage('assistant', 'Thinking...');

    this.aiStreaming = true;

    const safeUpdate = (text) => {
      if (assistantContentEl) {
        assistantContentEl.textContent = text;
        this._scrollAiChatToBottom();
      }
    };

    try {
      await runChatTurn({
        userMessage: trimmed,
        history,
        onUpdate: (partial) => {
          safeUpdate(partial);
        },
        onFinish: (finalText) => {
          safeUpdate(finalText);
          this.aiConversation.push({ role: 'assistant', content: finalText });
        },
        onError: (err) => {
          console.error('[AI] Error during chat turn:', err);
          safeUpdate('Sorry, something went wrong. Please try again.');
          this.showToast?.('AI error: ' + (err?.message || 'Unknown error'), 'error');
        }
      });
    } finally {
      this.aiStreaming = false;
    }
  };

  ide.initializeAIModel = async function initializeAIModel() {
    try {
      if (this.aiModelInitialized) {
        return true;
      }

      const loadingScreen = document.createElement('div');
      loadingScreen.id = 'model-loading-screen';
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
          <h2 style="margin-top: 0; color: #4CAF50;">Loading AI Model</h2>
          <p id="model-loading-desc" style="margin-bottom: 2rem;">Preparing AI model...</p>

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
              <span id="model-name">${localStorage.getItem('model') || 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC'}</span>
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
        description: loadingScreen.querySelector('#model-loading-desc'),
        lastUpdate: Date.now(),
        lastPercentage: 0
      };

      window.progressCallback = (report) => {
        if (!progress) return;

        const now = Date.now();
        const percentage = Math.round(report.progress * 100);

        if (progress.status) progress.status.textContent = report.text || 'Loading...';
        if (progress.percentage) progress.percentage.textContent = `${percentage}%`;
        if (progress.bar) progress.bar.style.width = `${percentage}%`;

        let phase = 'Initializing';
        if (report.text) {
          const lower = report.text.toLowerCase();
          if (lower.includes('cache')) phase = 'Downloading';
          else if (lower.includes('load')) phase = 'Loading';
          else if (lower.includes('gpu') || lower.includes('shader')) phase = 'Initializing GPU';
        }

        if (progress.phase) {
          const timeStr = new Date().toLocaleTimeString();
          progress.phase.textContent = `${phase} • ${timeStr}`;
        }

        if (progress.details && report.text) {
          const detailLine = `[${new Date().toLocaleTimeString()}] ${report.text}`;
          progress.details.textContent = detailLine + '\n' + progress.details.textContent;
          const lines = progress.details.textContent.split('\n');
          if (lines.length > 10) {
            progress.details.textContent = lines.slice(0, 10).join('\n');
          }
        }

        if (progress.modelStatus) {
          if (percentage < 10) progress.modelStatus.textContent = 'Starting...';
          else if (percentage < 50) progress.modelStatus.textContent = 'Loading model...';
          else if (percentage < 90) progress.modelStatus.textContent = 'Initializing AI...';
          else progress.modelStatus.textContent = 'Almost ready...';
        }

        if (progress.description) {
          if (phase === 'Downloading') {
            progress.description.textContent = 'Downloading model weights... (This only happens once)';
          } else if (phase === 'Loading') {
            progress.description.textContent = 'Loading model into memory...';
          } else if (phase === 'Initializing GPU') {
            progress.description.textContent = 'Initializing GPU acceleration...';
          }
        }

        if (progress.lastUpdate && percentage > progress.lastPercentage) {
          const timeDiff = (now - progress.lastUpdate) / 1000;
          const progressDiff = percentage - progress.lastPercentage;
          if (timeDiff > 0 && progressDiff > 0 && progress.speed) {
            const speed = Math.round(progressDiff / timeDiff);
            progress.speed.textContent = `${speed}%/s`;
          }
        }

        progress.lastUpdate = now;
        progress.lastPercentage = percentage;
      };

      const { initializeChatEngine } = await import('../engine.js');

      try {
        await initializeChatEngine();
        this.aiModelInitialized = true;

        if (loadingScreen.parentNode) {
          loadingScreen.style.transition = 'opacity 0.5s ease';
          loadingScreen.style.opacity = '0';
          setTimeout(() => {
            if (loadingScreen.parentNode) {
              loadingScreen.remove();
            }
          }, 500);
        }

        return true;
      } catch (error) {
        console.error('Error initializing AI model:', error);
        this.showToast('Failed to initialize AI model: ' + error.message, 'error');

        if (loadingScreen) {
          const errorMessage = document.createElement('div');
          errorMessage.style.color = '#ff6b6b';
          errorMessage.style.marginTop = '1rem';
          errorMessage.textContent = 'Error: ' + (error.message || 'Failed to load model');
          const details = loadingScreen.querySelector('#progress-details');
          if (details) details.appendChild(errorMessage);

          const retryButton = document.createElement('button');
          retryButton.textContent = 'Retry';
          retryButton.style.marginTop = '1rem';
          retryButton.style.padding = '0.5rem 1rem';
          retryButton.style.background = '#4CAF50';
          retryButton.style.color = 'white';
          retryButton.style.border = 'none';
          retryButton.style.borderRadius = '4px';
          retryButton.style.cursor = 'pointer';
          retryButton.onclick = () => {
            loadingScreen.remove();
            this.initializeAIModel();
          };
          if (details) details.appendChild(retryButton);
        }

        return false;
      }
    } catch (error) {
      console.error('Unexpected error in initializeAIModel:', error);
      const loadingScreen = document.getElementById('model-loading-screen');
      if (loadingScreen && loadingScreen.parentNode) {
        loadingScreen.remove();
      }
      this.showToast('An unexpected error occurred: ' + error.message, 'error');
      return false;
    }
  };
}
