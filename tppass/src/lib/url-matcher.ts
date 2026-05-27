export function matchUrl(pageUrl: string, entryUrl: string): boolean {
  try {
    const page = new URL(pageUrl);
    const entry = new URL(entryUrl);
    
    const pageHostname = page.hostname.toLowerCase();
    const entryHostname = entry.hostname.toLowerCase();
    
    // 完全匹配
    if (pageHostname === entryHostname) {
      return true;
    }
    
    // 子域名匹配：检查page域名是否以entry域名结尾（考虑子域名）
    // 例如：qiye.aliyun.com 匹配 aliyun.com
    if (pageHostname.endsWith('.' + entryHostname)) {
      return true;
    }
    
    // 反向匹配：检查entry域名是否以page域名结尾
    // 例如：aliyun.com 匹配 qiye.aliyun.com
    if (entryHostname.endsWith('.' + pageHostname)) {
      return true;
    }
    
    // 主域名匹配（取最后两部分）
    const pageMainDomain = getMainDomain(pageHostname);
    const entryMainDomain = getMainDomain(entryHostname);
    
    if (pageMainDomain && entryMainDomain && pageMainDomain === entryMainDomain) {
      return true;
    }
    
    return false;
  } catch {
    return false;
  }
}

function getMainDomain(hostname: string): string | null {
  const parts = hostname.split('.');
  
  if (parts.length < 2) return null;
  
  const lastPart = parts[parts.length - 1];
  const secondLastPart = parts[parts.length - 2];
  
  // 判断是否为多级TLD的规则：
  // 1. 如果TLD长度为2（如 uk, cn, jp）
  // 2. 且倒数第二部分长度≤3字符（如 co, com, net, gov）
  // 则认为是多级TLD，取最后三部分
  if (lastPart.length === 2 && secondLastPart.length <= 3) {
    if (parts.length >= 3) {
      return '.' + parts.slice(-3).join('.');
    }
  }
  
  // 否则取最后两部分
  return '.' + parts.slice(-2).join('.');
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
