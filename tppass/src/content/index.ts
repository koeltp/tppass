import { MESSAGE_TYPES } from '../lib/messages';
import { detectLoginForms, fillForm, watchForFormSubmission } from './form-detector';
import type { VaultEntry } from '../types';

let capturedCredentials: { username: string; password: string; url: string } | null = null;
let savePromptElement: HTMLElement | null = null;
let navigationTimer: ReturnType<typeof setTimeout> | null = null;

async function sendMessage(type: string, payload?: any): Promise<any> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, payload }, (response) => {
      resolve(response);
    });
  });
}

function getCurrentUrl(): string {
  return window.location.href;
}

function createSavePrompt(url: string, username: string): HTMLElement {
  const container = document.createElement('div');
  container.id = 'tppass-save-prompt';
  container.innerHTML = `
    <div class="tppass-prompt-content">
      <div class="tppass-prompt-header">
        <span class="tppass-prompt-icon">🔐</span>
        <span class="tppass-prompt-title">TPPass</span>
        <button class="tppass-prompt-close" title="关闭">×</button>
      </div>
      <div class="tppass-prompt-body">
        <div class="tppass-prompt-message">是否保存此密码到 TPPass？</div>
        <div class="tppass-prompt-url">${url}</div>
        <div class="tppass-prompt-username">用户名: ${username}</div>
      </div>
      <div class="tppass-prompt-footer">
        <span class="tppass-prompt-countdown">60秒后自动关闭</span>
      </div>
      <div class="tppass-prompt-actions">
        <button class="tppass-prompt-save">保存</button>
        <button class="tppass-prompt-ignore">不保存</button>
      </div>
    </div>
  `;

  const style = document.createElement('style');
  style.textContent = `
    #tppass-save-prompt {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 14px;
      color: #1a1a2e;
    }

    .tppass-prompt-content {
      background: white;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
      width: 320px;
      overflow: hidden;
      animation: tppassSlideIn 0.3s ease-out;
    }

    @keyframes tppassSlideIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }

    .tppass-prompt-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      background: linear-gradient(135deg, #1a73e8, #1557b0);
      color: white;
    }

    .tppass-prompt-icon {
      font-size: 18px;
    }

    .tppass-prompt-title {
      flex: 1;
      font-weight: 600;
      font-size: 14px;
    }

    .tppass-prompt-close {
      background: rgba(255, 255, 255, 0.15);
      border: none;
      color: white;
      font-size: 20px;
      width: 24px;
      height: 24px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      padding: 0;
    }

    .tppass-prompt-close:hover {
      background: rgba(255, 255, 255, 0.25);
    }

    .tppass-prompt-body {
      padding: 16px;
    }

    .tppass-prompt-message {
      font-weight: 500;
      margin-bottom: 8px;
      color: #1a1a2e;
    }

    .tppass-prompt-url {
      font-size: 12px;
      color: #5f6368;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-bottom: 4px;
    }

    .tppass-prompt-username {
      font-size: 12px;
      color: #5f6368;
    }

    .tppass-prompt-footer {
      padding: 8px 16px;
      background: #f0f4f8;
      text-align: center;
    }

    .tppass-prompt-countdown {
      font-size: 11px;
      color: #6b7280;
    }

    .tppass-prompt-actions {
      display: flex;
      gap: 8px;
      padding: 12px 16px;
      background: #f5f7fa;
    }

    .tppass-prompt-save,
    .tppass-prompt-ignore {
      flex: 1;
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s;
    }

    .tppass-prompt-save {
      background: #1a73e8;
      color: white;
    }

    .tppass-prompt-save:hover {
      background: #1557b0;
    }

    .tppass-prompt-ignore {
      background: #e8eaed;
      color: #3c4043;
    }

    .tppass-prompt-ignore:hover {
      background: #dadce0;
    }
  `;

  container.appendChild(style);
  return container;
}

function showSavePrompt(url: string, username: string, password: string): void {
  if (savePromptElement) {
    savePromptElement.remove();
  }

  capturedCredentials = { username, password, url };
  savePromptElement = createSavePrompt(url, username);
  document.body.appendChild(savePromptElement);

  const saveButton = savePromptElement.querySelector('.tppass-prompt-save') as HTMLButtonElement;
  const ignoreButton = savePromptElement.querySelector('.tppass-prompt-ignore') as HTMLButtonElement;
  const closeButton = savePromptElement.querySelector('.tppass-prompt-close') as HTMLButtonElement;
  const countdownElement = savePromptElement.querySelector('.tppass-prompt-countdown') as HTMLElement;

  saveButton.addEventListener('click', async () => {
    if (capturedCredentials) {
      console.log('TPPass: Saving credentials for', capturedCredentials.url);
      const response = await sendMessage(MESSAGE_TYPES.SAVE_CREDENTIALS, {
        url: capturedCredentials.url,
        username: capturedCredentials.username,
        password: capturedCredentials.password,
      });
      console.log('TPPass: Save response', response);
      if (response?.success) {
        showSaveSuccess();
      } else {
        console.error('TPPass: Save failed', response?.error);
        alert('保存失败: ' + (response?.error || '未知错误'));
      }
    }
    hideSavePrompt();
  });

  ignoreButton.addEventListener('click', () => {
    hideSavePrompt();
  });

  closeButton.addEventListener('click', () => {
    hideSavePrompt();
  });

  let countdown = 60;
  const countdownTimer = setInterval(() => {
    countdown--;
    if (countdownElement) {
      countdownElement.textContent = `${countdown}秒后自动关闭`;
    }
    if (countdown <= 0) {
      clearInterval(countdownTimer);
      if (savePromptElement && document.body.contains(savePromptElement)) {
        hideSavePrompt();
      }
    }
  }, 1000);
}

function showSaveSuccess(): void {
  const successElement = document.createElement('div');
  successElement.id = 'tppass-save-success';
  successElement.innerHTML = `
    <div class="tppass-success-content">
      <span class="tppass-success-icon">✓</span>
      <span class="tppass-success-message">密码已保存</span>
    </div>
  `;

  const style = document.createElement('style');
  style.textContent = `
    #tppass-save-success {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    }

    .tppass-success-content {
      background: #34a853;
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
      animation: tppassSuccessIn 0.3s ease-out;
    }

    @keyframes tppassSuccessIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }

    .tppass-success-icon {
      font-size: 16px;
      font-weight: bold;
    }

    .tppass-success-message {
      font-size: 14px;
      font-weight: 500;
    }
  `;

  successElement.appendChild(style);
  document.body.appendChild(successElement);

  setTimeout(() => {
    successElement.remove();
  }, 3000);
}

function hideSavePrompt(): void {
  if (savePromptElement) {
    savePromptElement.remove();
    savePromptElement = null;
  }
  capturedCredentials = null;
}

async function tryAutoFill(entryToFill?: VaultEntry, forceShowSelector = false): Promise<void> {
  const response = await sendMessage(MESSAGE_TYPES.GET_SETTINGS);
  if (!response?.success || !response.data.autoFillEnabled) return;

  let entries: VaultEntry[];
  
  if (entryToFill) {
    entries = [entryToFill];
  } else {
    const url = getCurrentUrl();
    const entriesResponse = await sendMessage(MESSAGE_TYPES.GET_VAULT_ENTRIES_FOR_URL, {
      url,
    });

    if (!entriesResponse?.success || !entriesResponse.data?.length) return;
    entries = entriesResponse.data;
  }

  // 使用直接填充方法，不依赖表单检测
  if (entries.length === 1 && !entryToFill && !forceShowSelector) {
    // 直接填充单个账号
    directFill(entries[0].username, entries[0].password);
  } else if ((entries.length > 1 && !entryToFill) || forceShowSelector) {
    // 显示账号选择器
    showAccountSelectorDirect(entries);
  } else if (entryToFill) {
    // 直接填充指定的账号
    directFill(entryToFill.username, entryToFill.password);
  }
}

function directFill(username: string, password: string): void {
  // 查找密码输入框（包括显示为文本的密码框）
  const passwordInputs = findPasswordInputs();
  
  for (const passwordField of passwordInputs) {
    const style = window.getComputedStyle(passwordField);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    
    // 设置密码
    setNativeValue(passwordField, password);
    passwordField.dispatchEvent(new Event('input', { bubbles: true }));
    passwordField.dispatchEvent(new Event('change', { bubbles: true }));
    
    // 查找并填充用户名
    const usernameField = findInputBefore(passwordField);
    if (usernameField) {
      setNativeValue(usernameField, username);
      usernameField.dispatchEvent(new Event('input', { bubbles: true }));
      usernameField.dispatchEvent(new Event('change', { bubbles: true }));
    }
    
    break;
  }
}

function findPasswordInputs(): HTMLInputElement[] {
  const inputs: HTMLInputElement[] = [];
  
  // 首先查找真正的密码输入框
  const passwordTypeInputs = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
  passwordTypeInputs.forEach(input => inputs.push(input));
  
  // 然后查找可能是密码框但显示为文本的输入框（点击眼睛后）
  const textInputs = document.querySelectorAll<HTMLInputElement>('input[type="text"]');
  textInputs.forEach(input => {
    const name = (input.name || '').toLowerCase();
    const id = (input.id || '').toLowerCase();
    const className = (input.className || '').toLowerCase();
    const dataType = (input.getAttribute('data-type') || '').toLowerCase();
    
    // 检查是否是密码框（可能被眼睛图标切换成了 text 类型）
    if (
      name.includes('password') ||
      id.includes('password') ||
      className.includes('password') ||
      dataType.includes('password') ||
      input.getAttribute('data-role') === 'password'
    ) {
      inputs.push(input);
    }
  });
  
  return inputs;
}

function showAccountSelector(entries: VaultEntry[], forms: ReturnType<typeof detectLoginForms>): void {
  const container = document.createElement('div');
  container.id = 'tppass-account-selector';
  container.innerHTML = `
    <div class="tppass-selector-content">
      <div class="tppass-selector-header">
        <span class="tppass-selector-icon">🔐</span>
        <span class="tppass-selector-title">选择账号</span>
        <button class="tppass-selector-close" title="关闭">×</button>
      </div>
      <div class="tppass-selector-list">
        ${entries.map((entry, index) => `
          <div class="tppass-selector-item" data-index="${index}">
            <div class="tppass-selector-item-icon">👤</div>
            <div class="tppass-selector-item-info">
              <div class="tppass-selector-item-username">${entry.username}</div>
              <div class="tppass-selector-item-url">${entry.url}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  const style = document.createElement('style');
  style.textContent = `
    #tppass-account-selector {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 14px;
      color: #1a1a2e;
    }

    .tppass-selector-content {
      background: white;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
      width: 320px;
      overflow: hidden;
      animation: tppassSlideIn 0.3s ease-out;
    }

    @keyframes tppassSlideIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }

    .tppass-selector-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      background: linear-gradient(135deg, #1a73e8, #1557b0);
      color: white;
    }

    .tppass-selector-icon {
      font-size: 18px;
    }

    .tppass-selector-title {
      flex: 1;
      font-weight: 600;
      font-size: 14px;
    }

    .tppass-selector-close {
      background: rgba(255, 255, 255, 0.15);
      border: none;
      color: white;
      font-size: 20px;
      width: 24px;
      height: 24px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      padding: 0;
    }

    .tppass-selector-close:hover {
      background: rgba(255, 255, 255, 0.25);
    }

    .tppass-selector-list {
      max-height: 250px;
      overflow-y: auto;
    }

    .tppass-selector-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      cursor: pointer;
      border-bottom: 1px solid #f0f0f0;
      transition: background 0.2s;
    }

    .tppass-selector-item:last-child {
      border-bottom: none;
    }

    .tppass-selector-item:hover {
      background: #f5f7fa;
    }

    .tppass-selector-item-icon {
      font-size: 20px;
    }

    .tppass-selector-item-info {
      flex: 1;
      min-width: 0;
    }

    .tppass-selector-item-username {
      font-weight: 500;
      color: #1a1a2e;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .tppass-selector-item-url {
      font-size: 12px;
      color: #5f6368;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 2px;
    }
  `;

  container.appendChild(style);
  document.body.appendChild(container);

  const closeButton = container.querySelector('.tppass-selector-close') as HTMLButtonElement;
  const items = container.querySelectorAll('.tppass-selector-item');

  closeButton.addEventListener('click', () => {
    container.remove();
  });

  items.forEach((item) => {
    item.addEventListener('click', () => {
      const index = parseInt(item.getAttribute('data-index') || '0');
      const entry = entries[index];
      for (const form of forms) {
        fillForm(form, entry.username, entry.password);
        break;
      }
      container.remove();
    });
  });
}

function showAccountSelectorDirect(entries: VaultEntry[]): void {
  const container = document.createElement('div');
  container.id = 'tppass-account-selector';
  container.innerHTML = `
    <div class="tppass-selector-content">
      <div class="tppass-selector-header">
        <span class="tppass-selector-icon">🔐</span>
        <span class="tppass-selector-title">选择账号</span>
        <button class="tppass-selector-close" title="关闭">×</button>
      </div>
      <div class="tppass-selector-list">
        ${entries.map((entry, index) => `
          <div class="tppass-selector-item" data-index="${index}">
            <div class="tppass-selector-item-icon">👤</div>
            <div class="tppass-selector-item-info">
              <div class="tppass-selector-item-username">${entry.username}</div>
              <div class="tppass-selector-item-url">${entry.url}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  const style = document.createElement('style');
  style.textContent = `
    #tppass-account-selector {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 14px;
      color: #1a1a2e;
    }

    .tppass-selector-content {
      background: white;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
      width: 320px;
      overflow: hidden;
      animation: tppassSlideIn 0.3s ease-out;
    }

    @keyframes tppassSlideIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }

    .tppass-selector-header {
      display: flex;
      align-items: center;
      padding: 12px 16px;
      background: linear-gradient(135deg, #6366f1, #8b5cf6);
      color: white;
    }

    .tppass-selector-icon {
      font-size: 18px;
    }

    .tppass-selector-title {
      flex: 1;
      font-weight: 600;
      font-size: 14px;
    }

    .tppass-selector-close {
      background: rgba(255, 255, 255, 0.15);
      border: none;
      color: white;
      font-size: 20px;
      width: 24px;
      height: 24px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      padding: 0;
    }

    .tppass-selector-close:hover {
      background: rgba(255, 255, 255, 0.25);
    }

    .tppass-selector-list {
      max-height: 250px;
      overflow-y: auto;
    }

    .tppass-selector-item {
      display: flex;
      align-items: center;
      padding: 10px 16px;
      cursor: pointer;
      border-bottom: 1px solid #eee;
      transition: background 0.2s;
    }

    .tppass-selector-item:hover {
      background: #f5f7fa;
    }

    .tppass-selector-item:last-child {
      border-bottom: none;
    }

    .tppass-selector-item-icon {
      font-size: 20px;
      margin-right: 12px;
    }

    .tppass-selector-item-info {
      flex: 1;
      min-width: 0;
    }

    .tppass-selector-item-username {
      font-weight: 500;
      font-size: 14px;
      color: #1a1a2e;
    }

    .tppass-selector-item-url {
      font-size: 12px;
      color: #6b7280;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 2px;
    }
  `;

  container.appendChild(style);
  document.body.appendChild(container);

  const closeButton = container.querySelector('.tppass-selector-close') as HTMLButtonElement;
  const items = container.querySelectorAll('.tppass-selector-item');

  closeButton.addEventListener('click', () => {
    container.remove();
  });

  items.forEach((item) => {
    item.addEventListener('click', () => {
      const index = parseInt(item.getAttribute('data-index') || '0');
      const entry = entries[index];
      // 使用直接填充方法
      directFill(entry.username, entry.password);
      container.remove();
    });
  });
}

function watchForms(): void {
  console.log('TPPass: 开始监听表单...');
  
  // 监听传统 <form> 标签内的表单提交
  const forms = document.querySelectorAll('form');
  console.log('TPPass: 找到表单数量:', forms.length);
  
  forms.forEach((form) => {
    watchForFormSubmission(form as HTMLFormElement, (username, password) => {
      console.log('TPPass: 捕获到表单提交:', { username, password: '***' });
      captureCredentialsForLater(username, password);
    });
  });

  // 监听不在 <form> 标签内的密码输入框（现代 SPA 网站常用）
  const passwordInputs = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
  console.log('TPPass: 找到密码输入框数量:', passwordInputs.length);
  
  passwordInputs.forEach((passwordField) => {
    // 检查是否已经在 form 内（避免重复监听）
    if (passwordField.closest('form')) return;
    
    // 获取附近的提交按钮
    const submitButton = findSubmitButtonNearPassword(passwordField);
    console.log('TPPass: 密码框附近找到提交按钮:', !!submitButton);
    
    if (submitButton) {
      const handler = () => {
        const username = findUsernameFieldNearPassword(passwordField);
        console.log('TPPass: 点击提交按钮，捕获凭证:', { username: username?.value || '', password: '***' });
        if (passwordField?.value) {
          captureCredentialsForLater(username?.value || '', passwordField.value);
        }
      };
      submitButton.addEventListener('click', handler, { once: true });
    }
  });
}

function findUsernameFieldNearPassword(passwordField: HTMLInputElement): HTMLInputElement | null {
  // 查找密码框附近的用户名输入框
  const parent = passwordField.parentElement;
  if (parent) {
    const selectors = [
      'input[type="email"]',
      'input[name="email"]',
      'input[name="username"]',
      'input[name="user"]',
      'input[name="login"]',
      'input[id="email"]',
      'input[id="username"]',
      'input[autocomplete="username"]',
      'input[autocomplete="email"]',
    ];
    for (const selector of selectors) {
      const field = parent.querySelector<HTMLInputElement>(selector);
      if (field) return field;
    }
  }
  
  // 查找密码框之前的输入框
  const allInputs = document.querySelectorAll<HTMLInputElement>('input');
  let foundPassword = false;
  for (const input of allInputs) {
    if (input === passwordField) {
      foundPassword = true;
      continue;
    }
    if (foundPassword) break;
    if (input.type === 'email' || input.type === 'text') {
      return input;
    }
  }
  
  return null;
}

function findSubmitButtonNearPassword(passwordField: HTMLInputElement): HTMLElement | null {
  // 查找密码框附近的提交按钮
  const parent = passwordField.parentElement;
  if (parent) {
    const button = parent.querySelector<HTMLElement>('button[type="submit"], button[type="button"]');
    if (button && isElementVisible(button)) return button;
  }
  
  const grandParent = parent?.parentElement;
  if (grandParent) {
    const button = grandParent.querySelector<HTMLElement>('button[type="submit"], button[type="button"]');
    if (button && isElementVisible(button)) return button;
  }
  
  return null;
}

function isElementVisible(element: HTMLElement): boolean {
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden' && element.offsetParent !== null;
}

function captureCredentialsForLater(username: string, password: string): void {
  if (navigationTimer) {
    clearTimeout(navigationTimer);
  }
  
  const credentials = { 
    username, 
    password, 
    url: getCurrentUrl(),
    timestamp: Date.now()
  };

  chrome.storage.local.set({ 'tppass_pending_credentials': credentials });
}

async function checkForPendingCredentials(): Promise<void> {
  const result = await chrome.storage.local.get('tppass_pending_credentials');
  const pending = result.tppass_pending_credentials;
  
  if (!pending) return;

  const now = Date.now();
  if (now - pending.timestamp > 60000) {
    await chrome.storage.local.remove('tppass_pending_credentials');
    return;
  }

  const currentUrl = getCurrentUrl();
  const pendingUrl = new URL(pending.url);
  const currentHost = new URL(currentUrl).hostname;

  if (currentHost === pendingUrl.hostname) {
    const hasLoginForm = detectLoginForms().length > 0;
    
    if (!hasLoginForm || currentUrl !== pending.url) {
      // 检查是否已存在相同的账号密码（只在 vault 解锁时检查）
      try {
        const entriesResponse = await sendMessage(MESSAGE_TYPES.GET_VAULT_ENTRIES_FOR_URL, {
          url: pending.url,
        });

        if (entriesResponse?.success && entriesResponse.data?.length > 0) {
          // 检查是否有完全匹配的条目（URL + 用户名 + 密码都相同）
          const existingEntry = entriesResponse.data.find(
            (entry: VaultEntry) => 
              entry.username === pending.username && 
              entry.password === pending.password
          );

          if (existingEntry) {
            // 完全匹配，不显示保存提示
            await chrome.storage.local.remove('tppass_pending_credentials');
            return;
          }
        }
      } catch (error) {
        // 如果查询失败（比如 vault 未解锁），仍然显示保存提示
        console.log('TPPass: Vault query failed, showing save prompt anyway');
      }

      // 没有完全匹配的条目，显示保存提示
      showSavePrompt(pending.url, pending.username, pending.password);
      await chrome.storage.local.remove('tppass_pending_credentials');
    }
  }
}

function init(): void {
  setTimeout(tryAutoFill, 1000);
  setTimeout(checkForPendingCredentials, 1500);
  watchForms();

  const observer = new MutationObserver(() => {
    watchForms();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === MESSAGE_TYPES.AUTOFILL || message.type === 'tppass_autofill') {
    if (message.username && message.password) {
      // 从 popup 发送的自动填充请求，包含具体的账号密码
      // 直接查找密码输入框并填充，不依赖表单检测
      const passwordInputs = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
      let filled = false;
      
      for (const passwordField of passwordInputs) {
        // 检查是否是可见的输入框
        const style = window.getComputedStyle(passwordField);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        
        // 设置密码
        setNativeValue(passwordField, message.password);
        passwordField.dispatchEvent(new Event('input', { bubbles: true }));
        passwordField.dispatchEvent(new Event('change', { bubbles: true }));
        
        // 查找并填充用户名
        const usernameField = findInputBefore(passwordField);
        if (usernameField) {
          setNativeValue(usernameField, message.username);
          usernameField.dispatchEvent(new Event('input', { bubbles: true }));
          usernameField.dispatchEvent(new Event('change', { bubbles: true }));
        }
        
        filled = true;
        break;
      }
      
      if (filled) {
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: '未找到登录表单' });
      }
    } else {
      // 从右键菜单或扩展调用，强制显示账号选择器（即使已填充）
      tryAutoFill(undefined, true).then(() => sendResponse({ success: true }));
      return true;
    }
  }
  return false;
});

function findInputBefore(passwordField: HTMLInputElement): HTMLInputElement | null {
  // 查找密码框之前的输入框作为用户名输入框
  const allInputs = document.querySelectorAll<HTMLInputElement>('input');
  let foundPassword = false;
  
  for (const input of allInputs) {
    if (input === passwordField) {
      foundPassword = true;
      continue;
    }
    if (foundPassword) break;
    
    // 检查是否是用户名类型的输入框
    const type = input.type.toLowerCase();
    if (type === 'text' || type === 'email') {
      return input;
    }
    
    // 检查 name 属性
    const name = (input.name || '').toLowerCase();
    if (name.includes('email') || name.includes('user') || name.includes('login') || name.includes('account')) {
      return input;
    }
  }
  
  // 如果没找到，查找密码框附近的输入框
  const parent = passwordField.parentElement;
  if (parent) {
    const inputs = parent.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="email"]');
    if (inputs.length > 0) return inputs[0];
  }
  
  return null;
}

function setNativeValue(element: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(element, value);
  } else {
    element.value = value;
  }
}

init();