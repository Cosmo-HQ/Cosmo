// aiService.js - Cosmo AI Panel Service
// Thin wrapper around WebLLM engine.js for the IDE AI panel.

import { initializeChatEngine, generateChatResponse, isEngineInitialized } from './engine.js';

/** Ensure the WebLLM engine is initialized and ready. */
export async function ensureModelReady() {
  if (typeof isEngineInitialized === 'function' && isEngineInitialized()) {
    return true;
  }
  await initializeChatEngine();
  return true;
}

/**
 * Run a single chat turn for the Cosmo AI panel.
 *
 * @param {Object} params
 * @param {string} params.userMessage - The latest user message.
 * @param {Array<{role: string, content: string}>} params.history - Prior turns (system/user/assistant) for this panel.
 * @param {(partial: string) => void} params.onUpdate - Called with streaming partial text.
 * @param {(final: string) => void} params.onFinish - Called once with the final text.
 * @param {(err: Error) => void} params.onError - Called if generation fails.
 */
export async function runChatTurn({ userMessage, history, onUpdate, onFinish, onError }) {
  try {
    await ensureModelReady();
    await generateChatResponse(userMessage, history || [], onUpdate, onFinish, onError);
  } catch (error) {
    if (onError) onError(error);
    else console.error('AI turn failed:', error);
  }
}
