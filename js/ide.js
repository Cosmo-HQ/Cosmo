import { attachFileSystemMethods } from './ide/fs.js';
import { attachTabMethods } from './ide/tabs.js';
import { attachAiMethods } from './ide/ai.js';
import { attachLayoutMethods } from './ide/layout.js';
import { attachInitMethods } from './ide/init.js';
import { attachMenuMethods } from './ide/menu.js';
import { attachEditorMethods } from './ide/editor.js';
import { attachSettingsMethods } from './ide/settings.js';
import { attachToolbarMethods } from './ide/toolbar.js';

// Cosmo IDE - Main Application
export default class CosmoIDE {
  constructor() {
    this.currentFile = null;
    this.editors = new Map();
    this.activeEditor = null;
    this.fileSystem = null;
    this.projectsRootHandle = null;
    this.currentProjectHandle = null;

    // UI state
    this.terminalVisible = true;
    this.aiModelInitialized = false;
    this.db = null;

    // AI panel state
    this.aiConversation = [];
    this.aiStreaming = false;

    // Editor state
    this.editor = null; // CodeMirror instance
    this.tabs = []; // {id, name, handle, doc, isPreview, isDirty}
    this.activeTabId = null;
    this.previewTabId = null;
    this._tabIdSeq = 1;
    this._pendingDirtyCloseTabId = null;

    // Attach modular helpers for filesystem, tabs/editor, AI panel, layout/UI, init, menu, editor bootstrap, settings, and toolbar
    attachFileSystemMethods(this);
    attachTabMethods(this);
    attachAiMethods(this);
    attachLayoutMethods(this);
    attachInitMethods(this);
    attachMenuMethods(this);
    attachEditorMethods(this);
    attachSettingsMethods(this);
    attachToolbarMethods(this);
  }

}

// Note: The application is now initialized from index.html
// This file only exports the CosmoIDE class
