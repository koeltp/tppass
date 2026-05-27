import React, { useState, useEffect, useCallback } from 'react';
import { VaultEntry } from '../types';
import { isVaultInitialized, unlockVault, initVault, getEntries, addEntry, updateEntry, deleteEntry, searchEntries, getUnlockStatus } from './api';
import { generatePassword, checkPasswordStrength } from '../lib/password-gen';
import './styles.css';

const App: React.FC = () => {
  const [view, setView] = useState<'unlock' | 'vault' | 'edit' | 'add' | 'generator'>('unlock');
  const [masterPassword, setMasterPassword] = useState('');
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingEntry, setEditingEntry] = useState<VaultEntry | null>(null);
  const [newEntry, setNewEntry] = useState({ url: '', name: '', username: '', password: '', notes: '' });
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    (async () => {
      const isInit = await isVaultInitialized();
      setInitialized(isInit);
      
      if (isInit) {
        const unlockStatus = await getUnlockStatus();
        if (unlockStatus && unlockStatus.unlocked && unlockStatus.masterPassword) {
          setMasterPassword(unlockStatus.masterPassword);
          const data = await getEntries(unlockStatus.masterPassword);
          setEntries(data);
          setView('vault');
        }
      }
    })();
  }, []);

  const handleUnlock = async () => {
    if (!masterPassword) {
      setError('请输入主密码');
      return;
    }
    setError('');

    if (initialized) {
      const unlocked = await unlockVault(masterPassword);
      if (unlocked) {
        const data = await getEntries(masterPassword);
        setEntries(data);
        setView('vault');
      } else {
        setError('主密码错误');
      }
    } else {
      const success = await initVault(masterPassword);
      if (success) {
        setEntries([]);
        setView('vault');
      } else {
        setError('初始化失败');
      }
    }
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
    if (confirm('确定要删除这个密码吗？')) {
      await deleteEntry(masterPassword, id);
      const data = await getEntries(masterPassword);
      setEntries(data);
    }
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

  const handleStartAdd = () => {
    setNewEntry({ url: '', name: '', username: '', password: '', notes: '' });
    setView('add');
  };

  const getFaviconUrl = (url: string): string => {
    try {
      const domain = new URL(url).hostname;
      // 优先从网站本身获取favicon
      return `https://${domain}/favicon.ico`;
    } catch {
      return '';
    }
  };

  return (
    <div className="vault-page">
      {view === 'unlock' && (
        <div className="unlock-container">
          <div className="unlock-card">
            <div className="unlock-header">
              <div className="logo-icon">🔐</div>
              <h1 className="title">TPPass Vault</h1>
              <p className="subtitle">您的安全密码管理器</p>
            </div>
            {error && <div className="error-message">{error}</div>}
            <div className="unlock-form">
              <input
                type="password"
                className="modern-input"
                placeholder="输入主密码"
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                autoFocus
              />
              <button className="btn btn-primary btn-large" onClick={handleUnlock}>
                {initialized ? '解锁密码库' : '创建密码库'}
              </button>
            </div>
          </div>
        </div>
      )}

      {view === 'vault' && (
        <div className="vault-container">
          {/* 顶部导航 */}
          <header className="vault-header">
            <div className="header-left">
              <div className="logo-icon-small">🔐</div>
              <span className="vault-title">TPPass Vault</span>
            </div>
            <div className="header-center">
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
            </div>
            <div className="header-right">
              <button className="btn btn-primary" onClick={handleStartAdd}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <span>添加密码</span>
              </button>
            </div>
          </header>

          {/* 密码卡片网格 */}
          <main className="vault-content">
            {entries.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📭</div>
                <p className="empty-text">暂无密码</p>
                <button className="btn btn-primary" onClick={handleStartAdd}>
                  添加第一个密码
                </button>
              </div>
            ) : (
              <div className="cards-grid">
                {entries.map((entry, index) => (
                  <div 
                    key={entry.id} 
                    className="vault-card"
                  >
                    <div className="card-header">
                      <div className="card-favicon-wrapper">
                        <img 
                          src={getFaviconUrl(entry.url)} 
                          alt=""
                          className="card-favicon"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </div>
                    </div>
                    <div className="card-body">
                      <h3 className="card-name">{entry.name}</h3>
                      <p className="card-username">{entry.username}</p>
                    </div>
                    <div className="card-url">{entry.url}</div>
                    <div className="card-actions">
                      <button 
                        className="action-btn" 
                        onClick={() => navigator.clipboard.writeText(entry.username)}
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
                        onClick={() => navigator.clipboard.writeText(entry.password)}
                        title="复制密码"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </button>
                      <button 
                        className="action-btn" 
                        onClick={() => { setEditingEntry(entry); setView('edit'); }}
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
                ))}
              </div>
            )}
          </main>
        </div>
      )}

      {(view === 'add' || view === 'edit') && (
        <div className="form-container">
          <div className="form-card">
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
                <div className="password-input-wrapper">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="modern-input password-input"
                    placeholder="密码"
                    value={editingEntry?.password || newEntry.password}
                    onChange={(e) => editingEntry ? setEditingEntry({ ...editingEntry, password: e.target.value }) : setNewEntry({ ...newEntry, password: e.target.value })}
                  />
                  <button 
                    type="button"
                    className="toggle-password-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    title={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      {showPassword ? (
                        <>
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </>
                      ) : (
                        <>
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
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
        </div>
      )}
    </div>
  );
};

export default App;