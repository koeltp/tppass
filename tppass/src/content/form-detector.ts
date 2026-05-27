import { MESSAGE_TYPES } from '../lib/messages';

export interface DetectedForm {
  form: HTMLFormElement;
  usernameField: HTMLInputElement | null;
  passwordField: HTMLInputElement | null;
  submitButton: HTMLElement | null;
}

const USERNAME_SELECTORS = [
  'input[type="email"]',
  'input[name="email"]',
  'input[name="username"]',
  'input[name="user"]',
  'input[name="login"]',
  'input[name="account"]',
  'input[id="email"]',
  'input[id="username"]',
  'input[id="user"]',
  'input[id="login"]',
  'input[autocomplete="username"]',
  'input[autocomplete="email"]',
  'input[placeholder*="邮箱"]',
  'input[placeholder*="用户名"]',
  'input[placeholder*="账号"]',
  'input[placeholder*="email"]',
  'input[placeholder*="username"]',
  'input[aria-label*="email" i]',
  'input[aria-label*="username" i]',
  'input[type="text"][name*="user" i]',
  'input[type="text"][id*="user" i]',
];

const PASSWORD_SELECTORS = [
  'input[type="password"]',
  'input[autocomplete="current-password"]',
  'input[autocomplete="new-password"]',
];

const SUBMIT_SELECTORS = [
  'button[type="submit"]',
  'input[type="submit"]',
  'button[aria-label*="登录" i]',
  'button[aria-label*="login" i]',
  'button[aria-label*="sign in" i]',
  'button[type="button"]',
];

function findElement<T extends HTMLElement>(
  container: HTMLElement | Document,
  selectors: string[]
): T | null {
  for (const selector of selectors) {
    try {
      const el = container.querySelector<T>(selector);
      if (el && isVisible(el)) return el;
    } catch {
      continue;
    }
  }
  return null;
}

function isVisible(el: HTMLElement): boolean {
  try {
    const style = window.getComputedStyle(el);
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      !style.opacity || parseFloat(style.opacity) > 0
    );
  } catch {
    return true;
  }
}

function findUsernameField(form: HTMLFormElement): HTMLInputElement | null {
  return findElement<HTMLInputElement>(form, USERNAME_SELECTORS);
}

function findPasswordField(form: HTMLFormElement): HTMLInputElement | null {
  return findElement<HTMLInputElement>(form, PASSWORD_SELECTORS);
}

function findSubmitButton(form: HTMLFormElement): HTMLElement | null {
  const submit = findElement<HTMLElement>(form, SUBMIT_SELECTORS);

  if (submit && isVisible(submit)) {
    if (
      submit.tagName === 'BUTTON' &&
      submit.getAttribute('type') !== 'submit' &&
      submit.getAttribute('type') !== null
    ) {
      return null;
    }
    return submit;
  }

  return null;
}

function isLoginForm(form: HTMLFormElement, usernameField: HTMLInputElement | null, passwordField: HTMLInputElement | null): boolean {
  if (!passwordField) return false;

  const formText = (form.textContent || '').toLowerCase();
  const signupKeywords = ['sign up', 'register', '注册', 'create account', '创建账号'];
  const isSignupForm = signupKeywords.some((kw) => formText.includes(kw));

  return !isSignupForm;
}

export function detectLoginForms(): DetectedForm[] {
  const detected: DetectedForm[] = [];
  const seenPasswordFields = new Set<HTMLInputElement>();

  // 首先检测 <form> 标签内的表单
  const forms = document.querySelectorAll<HTMLFormElement>('form');
  for (const form of forms) {
    const passwordField = findPasswordField(form);
    if (passwordField) {
      seenPasswordFields.add(passwordField);
    }
    
    const usernameField = findUsernameField(form);

    if (!isLoginForm(form, usernameField, passwordField)) continue;

    const submitButton = findSubmitButton(form);

    detected.push({
      form,
      usernameField,
      passwordField,
      submitButton,
    });
  }

  // 然后检测不在 <form> 标签内的独立密码输入框（现代 SPA 网站常用）
  const passwordInputs = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
  for (const passwordField of passwordInputs) {
    if (seenPasswordFields.has(passwordField)) continue;
    
    // 查找附近的用户名输入框
    const usernameField = findUsernameFieldNearby(passwordField);
    
    // 检查是否是登录表单（不是注册表单）
    const parentText = (passwordField.parentElement?.textContent || '').toLowerCase();
    const signupKeywords = ['sign up', 'register', '注册', 'create account', '创建账号'];
    const isSignupForm = signupKeywords.some((kw) => parentText.includes(kw));
    if (isSignupForm) continue;

    // 查找附近的提交按钮
    const submitButton = findSubmitButtonNearby(passwordField);

    detected.push({
      form: passwordField.parentElement as HTMLFormElement || document.body as unknown as HTMLFormElement,
      usernameField,
      passwordField,
      submitButton,
    });
  }

  return detected;
}

function findUsernameFieldNearby(passwordField: HTMLInputElement): HTMLInputElement | null {
  // 先在同一个父元素下查找
  const parent = passwordField.parentElement;
  if (parent) {
    const usernameField = findElement<HTMLInputElement>(parent, USERNAME_SELECTORS);
    if (usernameField) return usernameField;
  }

  // 向上查找两级
  const grandParent = parent?.parentElement;
  if (grandParent) {
    const usernameField = findElement<HTMLInputElement>(grandParent, USERNAME_SELECTORS);
    if (usernameField) return usernameField;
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
    if (USERNAME_SELECTORS.some(selector => input.matches(selector))) {
      return input;
    }
  }

  return null;
}

function findSubmitButtonNearby(passwordField: HTMLInputElement): HTMLElement | null {
  // 在附近查找提交按钮
  const parent = passwordField.parentElement;
  if (parent) {
    const submit = findElement<HTMLElement>(parent, SUBMIT_SELECTORS);
    if (submit && isVisible(submit)) return submit;
  }

  const grandParent = parent?.parentElement;
  if (grandParent) {
    const submit = findElement<HTMLElement>(grandParent, SUBMIT_SELECTORS);
    if (submit && isVisible(submit)) return submit;
  }

  return null;
}

export function detectRegistrationForms(): DetectedForm[] {
  const forms = document.querySelectorAll<HTMLFormElement>('form');
  const detected: DetectedForm[] = [];

  for (const form of forms) {
    const usernameField = findUsernameField(form);
    const passwordField = findPasswordField(form);

    if (!passwordField) continue;

    const formText = (form.textContent || '').toLowerCase();
    const signupKeywords = ['sign up', 'register', '注册', 'create account', '创建账号', 'confirm password', '确认密码'];
    const isSignup = signupKeywords.some((kw) => formText.includes(kw));

    if (!isSignup && usernameField) continue;

    const submitButton = findSubmitButton(form);

    detected.push({
      form,
      usernameField,
      passwordField,
      submitButton,
    });
  }

  return detected;
}

export function fillForm(form: DetectedForm, username: string, password: string): boolean {
  let filled = false;

  if (form.usernameField) {
    setNativeValue(form.usernameField, username);
    form.usernameField.dispatchEvent(new Event('input', { bubbles: true }));
    form.usernameField.dispatchEvent(new Event('change', { bubbles: true }));
    filled = true;
  }

  if (form.passwordField) {
    setNativeValue(form.passwordField, password);
    form.passwordField.dispatchEvent(new Event('input', { bubbles: true }));
    form.passwordField.dispatchEvent(new Event('change', { bubbles: true }));
    filled = true;
  }

  return filled;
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

export function simulateClick(element: HTMLElement): void {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

export function watchForFormSubmission(
  form: HTMLFormElement,
  onCapture: (username: string, password: string) => void
): void {
  const handler = () => {
    const username = form.querySelector<HTMLInputElement>('input[type="email"], input[name="email"], input[name="username"], input[type="text"]');
    const password = form.querySelector<HTMLInputElement>('input[type="password"]');

    if (password?.value) {
      onCapture(username?.value || '', password.value);
    }
  };

  form.addEventListener('submit', handler);
  
  // 监听登录按钮的点击事件
  const submitButton = form.querySelector('button[type="submit"], button[type="button"], input[type="submit"]');
  if (submitButton) {
    submitButton.addEventListener('click', handler);
  }
}
