export function matchUrl(pageUrl: string, entryUrl: string): boolean {
  try {
    const page = new URL(pageUrl);
    const entry = new URL(entryUrl);
    return page.hostname === entry.hostname;
  } catch {
    return false;
  }
}

export function getCurrentTabUrl(): Promise<string> {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.url) {
        resolve(tabs[0].url);
      } else {
        resolve('');
      }
    });
  });
}
