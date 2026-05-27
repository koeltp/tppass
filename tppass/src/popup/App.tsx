import React, { useState, useEffect, useCallback } from 'react';
import { PopupView, VaultEntry, DEFAULT_PASSWORD_OPTIONS, PasswordGeneratorOptions } from '../types';
import { isVaultInitialized, unlockVault, initVault, lockVault, getEntries, addEntry, updateEntry, deleteEntry, searchEntries, checkAutoLock, setUnlockTime, getSyncStatus, getPendingCredentials, clearPendingCredentials, tryAutoUnlock, getUnlockStatus } from './api';
import { generatePassword, checkPasswordStrength } from '../lib/password-gen';
import { getCurrentTabUrl } from '../lib/url-matcher';
import './styles.css';

const App: React.FC = () => {
  const [view, setView] = useState<PopupView>('unlock');
  const [masterPassword, setMasterPassword] = useState('');
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingEntry, setEditingEntry] = useState<VaultEntry | null>(null);
  const [newEntry, setNewEntry] = useState({ url: '', name: '', username: '', password: '', notes: '' });
  const [passGenOptions, setPassGenOptions] = useState<PasswordGeneratorOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [error, setError] = useState('');
  const [syncConnected, setSyncConnected] = useState(false);
  const [pendingCredentials, setPendingCredentials] = useState<{ url: string; username: string; password: string; timestamp: number } | null>(null);
  const [rememberPassword, setRememberPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'favorites' | 'recents'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  useEffect(() => {
    (async () => {
      const isInit = await isVaultInitialized();
      setInitialized(isInit);

      if (isInit) {
        // 首先检查 service-worker 是否已经解锁
        const unlockStatus = await getUnlockStatus();
        if (unlockStatus && unlockStatus.unlocked && unlockStatus.masterPassword) {
          // service-worker 已经解锁，直接使用
          setMasterPassword(unlockStatus.masterPassword);
          const data = await getEntries(unlockStatus.masterPassword);
          setEntries(data);
          const syncStatus = await getSyncStatus();
          setSyncConnected(syncStatus.connected);
          const pending = await getPendingCredentials();
          if (pending && Date.now() - pending.timestamp < 60000) {
            setPendingCredentials(pending);
          }
          setView('vault');
          startAutoLockTimer();
          return;
        }

        // 如果 service-worker 没有解锁，尝试自动解锁
        const autoUnlockedPassword = await tryAutoUnlock();
        if (autoUnlockedPassword) {
          setMasterPassword(autoUnlockedPassword);
          const data = await getEntries(autoUnlockedPassword);
          setEntries(data);
          const syncStatus = await getSyncStatus();
          setSyncConnected(syncStatus.connected);
          const pending = await getPendingCredentials();
          if (pending && Date.now() - pending.timestamp < 60000) {
            setPendingCredentials(pending);
          }
          setView('vault');
          startAutoLockTimer();
          return;
        }
      }

      setView('unlock');
    })();
  }, []);

  const startAutoLockTimer = useCallback(() => {
  }, []);

  

  const handleUnlock = async () => {
    if (!masterPassword) {
      setError('请输入主密码');
      return;
    }
    setError('');

    if (initialized) {
      const unlocked = await unlockVault(masterPassword, rememberPassword);
      if (unlocked) {
        await setUnlockTime();
        const data = await getEntries(masterPassword);
        setEntries(data);
        const syncStatus = await getSyncStatus();
        setSyncConnected(syncStatus.connected);
        const pending = await getPendingCredentials();
        if (pending && Date.now() - pending.timestamp < 60000) {
          setPendingCredentials(pending);
        }
        setView('vault');
        startAutoLockTimer();
      } else {
        setError('主密码错误');
      }
    } else {
      const success = await initVault(masterPassword);
      if (success) {
        await setUnlockTime();
        setEntries([]);
        const syncStatus = await getSyncStatus();
        setSyncConnected(syncStatus.connected);
        const pending = await getPendingCredentials();
        if (pending && Date.now() - pending.timestamp < 60000) {
          setPendingCredentials(pending);
        }
        setView('vault');
        startAutoLockTimer();
      } else {
        setError('初始化失败');
      }
    }
  };

  const handleLock = async () => {
    await lockVault();
    setMasterPassword('');
    setView('unlock');
    setEntries([]);
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.trim()) {
      const results = await searchEntries(masterPassword, query);
      setEntries(results);
    } else {
      const data = await getEntries(masterPassword);
      setEntries(data);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteEntry(masterPassword, id);
    const data = await getEntries(masterPassword);
    setEntries(data);
  };

  const handleSaveEntry = async () => {
    if (editingEntry) {
      await updateEntry(masterPassword, editingEntry);
    } else {
      await addEntry(masterPassword, newEntry);
    }
    const data = await getEntries(masterPassword);
    setEntries(data);
    setEditingEntry(null);
    setNewEntry({ url: '', name: '', username: '', password: '', notes: '' });
    setView('vault');
  };

  const handleStartAdd = async () => {
    const url = await getCurrentTabUrl();
    setNewEntry({ url, name: '', username: '', password: '', notes: '' });
    setView('add');
  };

  const handleSavePendingCredentials = async () => {
    if (!pendingCredentials) return;
    
    await addEntry(masterPassword, {
      url: pendingCredentials.url,
      name: new URL(pendingCredentials.url).hostname,
      username: pendingCredentials.username,
      password: pendingCredentials.password,
      notes: '',
    });
    
    await clearPendingCredentials();
    setPendingCredentials(null);
    const data = await getEntries(masterPassword);
    setEntries(data);
  };

  const handleIgnorePendingCredentials = async () => {
    await clearPendingCredentials();
    setPendingCredentials(null);
  };

  const handleGeneratePassword = () => {
    console.log('handleGeneratePassword called');
    console.log('passGenOptions:', passGenOptions);
    const password = generatePassword(passGenOptions);
    console.log('generated password:', password);
    setGeneratedPassword(password);
    setNewEntry({ ...newEntry, password });
  };

  const getFaviconUrl = (url: string): string => {
    try {
      const domain = new URL(url).hostname;
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
    } catch {
      return '';
    }
  };

  const filteredEntries = entries.filter(entry => {
    if (activeTab === 'favorites') return false; // TODO: 添加收藏功能
    if (activeTab === 'recents') {
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      return entry.updatedAt > oneDayAgo;
    }
    return true;
  });

  return (
    <div className="app">
      {view === 'unlock' && (
        <div className="unlock-view">
          <div className="unlock-header">
            <div className="logo-container">
              <div className="logo-icon">🔐</div>
            </div>
            <h1 className="title">TPPass</h1>
            <p className="subtitle">您的安全密码管理器</p>
          </div>
          
          {error && <div className="error-message">{error}</div>}
          
          <div className="unlock-form">
            <div className="input-group">
              <input
                type="password"
                className="modern-input"
                placeholder="输入主密码"
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                autoFocus
              />
            </div>
            
            <button className="btn btn-primary btn-large" onClick={handleUnlock}>
              {initialized ? '解锁密码库' : '创建密码库'}
            </button>
          </div>
        </div>
      )}

      {view === 'vault' && (
        <div className="vault-view">
          {/* 顶部搜索栏 */}
          <div className="vault-header">
            <div className="search-container">
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
              <input
                type="text"
                className="search-input"
                placeholder="搜索密码..."
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
              />
            </div>
            <button className="btn btn-vault" onClick={() => setViewMode(viewMode === 'list' ? 'grid' : 'list')} title="切换视图">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {viewMode === 'list' ? (
                  <>
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </>
                ) : (
                  <>
                    <line x1="8" y1="6" x2="21" y2="6" />
                    <line x1="8" y1="12" x2="21" y2="12" />
                    <line x1="8" y1="18" x2="21" y2="18" />
                    <line x1="3" y1="6" x2="3.01" y2="6" />
                    <line x1="3" y1="12" x2="3.01" y2="12" />
                    <line x1="3" y1="18" x2="3.01" y2="18" />
                  </>
                )}
              </svg>
              <span>Vault</span>
            </button>
            <button className="btn btn-icon" onClick={handleStartAdd} title="添加密码">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>

          {/* 分类标签 */}
          <div className="tab-bar">
            <button 
              className={`tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              全部
            </button>
            <button 
              className={`tab ${activeTab === 'favorites' ? 'active' : ''}`}
              onClick={() => setActiveTab('favorites')}
            >
              收藏
            </button>
            <button 
              className={`tab ${activeTab === 'recents' ? 'active' : ''}`}
              onClick={() => setActiveTab('recents')}
            >
              最近
            </button>
          </div>

          {/* 待保存的凭证 */}
          {pendingCredentials && (
            <div className="pending-credentials-card">
              <div className="pending-header">
                <div className="pending-icon"></div>
                <div className="pending-content">
                  <div className="pending-title">检测到新的登录凭证</div>
                  <div className="pending-url">{pendingCredentials.url}</div>
                  <div className="pending-username">{pendingCredentials.username}</div>
                </div>
              </div>
              <div className="pending-actions">
                <button className="btn btn-primary" onClick={handleSavePendingCredentials}>
                  保存
                </button>
                <button className="btn btn-secondary" onClick={handleIgnorePendingCredentials}>
                  忽略
                </button>
              </div>
            </div>
          )}

          {/* 密码列表 */}
          <div className={`password-list ${viewMode === 'grid' ? 'grid-view' : ''}`}>
            {filteredEntries.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📭</div>
                <p className="empty-text">暂无密码</p>
                <button className="btn btn-primary" onClick={handleStartAdd}>
                  添加第一个密码
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid-container">
                {filteredEntries.map((entry) => (
                  <div key={entry.id} className="password-grid-card" onClick={() => {
                    const tabs = chrome.tabs.query({ active: true, currentWindow: true });
                    tabs.then((tabsResult) => {
                      if (tabsResult[0].id) {
                        chrome.tabs.sendMessage(tabsResult[0].id, { 
                          type: 'tppass_autofill',
                          username: entry.username,
                          password: entry.password
                        });
                      }
                    });
                  }}>
                    <div className="grid-card-header">
                      <img 
                        src={getFaviconUrl(entry.url)} 
                        alt=""
                        className="grid-favicon"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                      <div className="grid-lock-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      </div>
                    </div>
                    <div className="grid-card-name">{entry.name}</div>
                    <div className="grid-card-username">{entry.username}</div>
                    <div className="grid-card-actions">
                      <button 
                        className="grid-action-btn" 
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(entry.username);
                        }}
                        title="复制用户名"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M8 11h4" />
                        </svg>
                      </button>
                      <button 
                        className="grid-action-btn" 
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(entry.password);
                        }}
                        title="复制密码"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </button>
                      <button 
                        className="grid-action-btn" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingEntry(entry); 
                          setView('edit'); 
                        }}
                        title="编辑"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </button>
                      <button 
                        className="grid-action-btn danger" 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(entry.id);
                        }}
                        title="删除"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              filteredEntries.map((entry) => (
                <div key={entry.id} className="password-card">
                  <div className="password-card-header">
                    <img 
                      src={getFaviconUrl(entry.url)} 
                      alt=""
                      className="favicon"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                    <div className="password-card-info">
                      <div className="password-card-name">{entry.name}</div>
                      <div className="password-card-username">{entry.username}</div>
                    </div>
                    <div className="password-card-actions">
                      <button 
                        className="action-btn" 
                        onClick={async () => {
                          const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
                          if (tabs[0].id) {
                            chrome.tabs.sendMessage(tabs[0].id, { 
                              type: 'tppass_autofill',
                              username: entry.username,
                              password: entry.password
                            });
                          }
                        }}
                        title="自动填充"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M12 15v2m-6 4h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2zm10-10V7a4 4 0 0 0-8 0v4h8z" />
                        </svg>
                      </button>
                      <button 
                        className="action-btn" 
                        onClick={() => {
                          navigator.clipboard.writeText(entry.username);
                        }}
                        title="复制用户名"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M8 11h4" />
                        </svg>
                      </button>
                      <button 
                        className="action-btn" 
                        onClick={() => {
                          navigator.clipboard.writeText(entry.password);
                        }}
                        title="复制密码"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </button>
                      <button 
                        className="action-btn" 
                        onClick={() => { console.log('edit clicked:', entry.id); setEditingEntry(entry); setView('edit'); }}
                        title="编辑"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </button>
                      <button 
                        className="action-btn danger" 
                        onClick={() => handleDelete(entry.id)}
                        title="删除"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div className="password-card-url">{entry.url}</div>
                </div>
              ))
            )}
          </div>

          {/* 底部导航栏 */}
          <div className="bottom-nav">
            <button className="nav-item active">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 11l9-9 9 9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9z" />
                <path d="M9 22V12h6v10" />
              </svg>
              <span>密码库</span>
            </button>
            <button className="nav-item" onClick={() => setView('generator')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
                <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
                <line x1="6" y1="6" x2="6.01" y2="6" />
                <line x1="6" y1="18" x2="6.01" y2="18" />
              </svg>
              <span>生成器</span>
            </button>
            <button className="nav-item" onClick={handleLock}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>锁定</span>
            </button>
          </div>

          {syncConnected && <div className="sync-indicator">✓ 已同步</div>}
        </div>
      )}

      {(view === 'add' || view === 'edit') && (
        <div className="form-view">
          <div className="form-header">
            <button className="btn btn-back" onClick={() => {
              setEditingEntry(null);
              setView('vault');
            }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>
            <h2>{editingEntry ? '编辑密码' : '添加密码'}</h2>
          </div>
          <div className="form-content">
            <div className="input-group">
              <label className="input-label">网站名称</label>
              <input
                type="text"
                className="modern-input"
                placeholder="例如：Google"
                value={editingEntry?.name || newEntry.name}
                onChange={(e) => editingEntry ? setEditingEntry({ ...editingEntry, name: e.target.value }) : setNewEntry({ ...newEntry, name: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label className="input-label">网站 URL</label>
              <input
                type="url"
                className="modern-input"
                placeholder="例如：https://google.com"
                value={editingEntry?.url || newEntry.url}
                onChange={(e) => editingEntry ? setEditingEntry({ ...editingEntry, url: e.target.value }) : setNewEntry({ ...newEntry, url: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label className="input-label">用户名</label>
              <input
                type="text"
                className="modern-input"
                placeholder="用户名或邮箱"
                value={editingEntry?.username || newEntry.username}
                onChange={(e) => editingEntry ? setEditingEntry({ ...editingEntry, username: e.target.value }) : setNewEntry({ ...newEntry, username: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label className="input-label">密码</label>
              <div className="password-input-group">
                <input
                  type="password"
                  className="modern-input"
                  placeholder="密码"
                  value={editingEntry?.password || newEntry.password}
                  onChange={(e) => editingEntry ? setEditingEntry({ ...editingEntry, password: e.target.value }) : setNewEntry({ ...newEntry, password: e.target.value })}
                />
                <button 
                  className="btn btn-icon"
                  onClick={() => {
                    const input = document.querySelector('.password-input-group input') as HTMLInputElement;
                    input.type = input.type === 'password' ? 'text' : 'password';
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="input-group">
              <label className="input-label">备注</label>
              <textarea
                className="modern-input textarea"
                placeholder="可选备注信息"
                value={editingEntry?.notes || newEntry.notes}
                onChange={(e) => editingEntry ? setEditingEntry({ ...editingEntry, notes: e.target.value }) : setNewEntry({ ...newEntry, notes: e.target.value })}
              />
            </div>
            <button className="btn btn-primary btn-large btn-block" onClick={handleSaveEntry}>
              保存
            </button>
          </div>
        </div>
      )}

      {view === 'generator' && (
        <div className="generator-view">
          <div className="form-header">
            <button className="btn btn-back" onClick={() => setView('vault')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>
            <h2>密码生成器</h2>
          </div>
          <div className="form-content">
            <div className="generated-password-display">
              <input
                type="text"
                className="modern-input generated"
                value={generatedPassword}
                readOnly
                onClick={() => navigator.clipboard.writeText(generatedPassword)}
              />
              <button 
                className="btn btn-primary"
                onClick={() => navigator.clipboard.writeText(generatedPassword)}
              >
                复制
              </button>
            </div>
            <div className="password-options">
              <div className="option-group">
                <label className="option-label">
                  <span>密码长度</span>
                  <input
                    type="number"
                    className="modern-input small"
                    min="4"
                    max="64"
                    value={passGenOptions.length}
                    onChange={(e) => setPassGenOptions({ ...passGenOptions, length: parseInt(e.target.value) || 16 })}
                  />
                </label>
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={passGenOptions.uppercase}
                  onChange={(e) => setPassGenOptions({ ...passGenOptions, uppercase: e.target.checked })}
                />
                <span>大写字母 (A-Z)</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={passGenOptions.lowercase}
                  onChange={(e) => setPassGenOptions({ ...passGenOptions, lowercase: e.target.checked })}
                />
                <span>小写字母 (a-z)</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={passGenOptions.numbers}
                  onChange={(e) => setPassGenOptions({ ...passGenOptions, numbers: e.target.checked })}
                />
                <span>数字 (0-9)</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={passGenOptions.symbols}
                  onChange={(e) => setPassGenOptions({ ...passGenOptions, symbols: e.target.checked })}
                />
                <span>特殊字符 (!@#$)</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={passGenOptions.excludeSimilar}
                  onChange={(e) => setPassGenOptions({ ...passGenOptions, excludeSimilar: e.target.checked })}
                />
                <span>排除相似字符 (0OIl1)</span>
              </label>
            </div>
            <button className="btn btn-primary btn-large btn-block" onClick={handleGeneratePassword}>
              生成密码
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;