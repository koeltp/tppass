import React, { useState, useEffect } from 'react';
import { getSettings, saveSettings, sendMessage } from './api';
import { AppSettings, DEFAULT_SETTINGS } from '../types';
import { MESSAGE_TYPES } from '../lib/messages';
import { getSyncServerUrl, setSyncServerUrl, syncForgotPassword } from '../lib/sync';

const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordMsgType, setPasswordMsgType] = useState<'success' | 'error'>('success');

  const [syncEmail, setSyncEmail] = useState('');
  const [syncPassword, setSyncPassword] = useState('');
  const [syncServerUrl, setSyncServerUrlState] = useState('http://localhost:3000');
  const [syncStatus, setSyncStatus] = useState<{ connected: boolean; email: string | null; lastSyncAt: number | null } | null>(null);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncMsgType, setSyncMsgType] = useState<'success' | 'error'>('success');
  const [syncing, setSyncing] = useState(false);

  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');
  const [forgotPasswordMsg, setForgotPasswordMsg] = useState('');
  const [forgotPasswordMsgType, setForgotPasswordMsgType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    (async () => {
      const data = await getSettings();
      if (data) setSettings(data);
      const url = await getSyncServerUrl();
      setSyncServerUrlState(url);
      const statusRes = await sendMessage(MESSAGE_TYPES.SYNC_GET_STATUS);
      if (statusRes?.success) setSyncStatus(statusRes.data);
    })();
  }, []);

  const handleSave = async () => {
    await saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleChangePassword = async () => {
    setPasswordMsg('');

    if (!oldPassword || !newPassword) {
      setPasswordMsg('请填写所有密码字段');
      setPasswordMsgType('error');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMsg('两次输入的新密码不一致');
      setPasswordMsgType('error');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordMsg('新密码至少需要8个字符');
      setPasswordMsgType('error');
      return;
    }

    const res = await sendMessage(MESSAGE_TYPES.CHANGE_MASTER_PASSWORD, {
      oldPassword,
      newPassword,
    });

    if (res?.data) {
      setPasswordMsg('主密码修改成功');
      setPasswordMsgType('success');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPasswordMsg('旧密码验证失败');
      setPasswordMsgType('error');
    }
  };

  const handleSyncRegister = async () => {
    setSyncMsg('');
    if (!syncEmail || !syncPassword) {
      setSyncMsg('邮箱和密码不能为空');
      setSyncMsgType('error');
      return;
    }
    try {
      await setSyncServerUrl(syncServerUrl);
      const res = await sendMessage(MESSAGE_TYPES.SYNC_REGISTER, { email: syncEmail, password: syncPassword });
      if (res?.success) {
        setSyncMsg('注册成功！');
        setSyncMsgType('success');
        setSyncStatus({ connected: true, email: syncEmail, lastSyncAt: Date.now() });
        setSyncPassword('');
      } else {
        setSyncMsg(res?.error || '注册失败');
        setSyncMsgType('error');
      }
    } catch (err: any) {
      setSyncMsg(err.message || '注册失败');
      setSyncMsgType('error');
    }
  };

  const handleSyncLogin = async () => {
    setSyncMsg('');
    if (!syncEmail || !syncPassword) {
      setSyncMsg('邮箱和密码不能为空');
      setSyncMsgType('error');
      return;
    }
    try {
      await setSyncServerUrl(syncServerUrl);
      const res = await sendMessage(MESSAGE_TYPES.SYNC_LOGIN, { email: syncEmail, password: syncPassword });
      if (res?.success) {
        setSyncMsg('登录成功！');
        setSyncMsgType('success');
        setSyncStatus({ connected: true, email: syncEmail, lastSyncAt: Date.now() });
        setSyncPassword('');
      } else {
        setSyncMsg(res?.error || '登录失败');
        setSyncMsgType('error');
      }
    } catch (err: any) {
      setSyncMsg(err.message || '登录失败');
      setSyncMsgType('error');
    }
  };

  const handleSyncUpload = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await sendMessage(MESSAGE_TYPES.SYNC_UPLOAD);
      if (res?.success) {
        setSyncMsg('上传成功 ✓');
        setSyncMsgType('success');
        const statusRes = await sendMessage(MESSAGE_TYPES.SYNC_GET_STATUS);
        if (statusRes?.success) setSyncStatus(statusRes.data);
      } else {
        setSyncMsg(res?.error || '上传失败');
        setSyncMsgType('error');
      }
    } catch (err: any) {
      setSyncMsg(err.message || '上传失败');
      setSyncMsgType('error');
    }
    setSyncing(false);
  };

  const handleSyncDownload = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await sendMessage(MESSAGE_TYPES.SYNC_DOWNLOAD);
      if (res?.success) {
        if (res.data) {
          setSyncMsg('下载成功 ✓');
        } else {
          setSyncMsg('服务器无数据');
        }
        setSyncMsgType('success');
        const statusRes = await sendMessage(MESSAGE_TYPES.SYNC_GET_STATUS);
        if (statusRes?.success) setSyncStatus(statusRes.data);
      } else {
        setSyncMsg(res?.error || '下载失败');
        setSyncMsgType('error');
      }
    } catch (err: any) {
      setSyncMsg(err.message || '下载失败');
      setSyncMsgType('error');
    }
    setSyncing(false);
  };

  const handleSyncLogout = async () => {
    await sendMessage(MESSAGE_TYPES.SYNC_LOGOUT);
    setSyncStatus({ connected: false, email: null, lastSyncAt: null });
    setSyncMsg('已退出同步');
    setSyncMsgType('success');
  };

  const handleForgotPassword = async () => {
    setForgotPasswordMsg('');
    if (!forgotPasswordEmail) {
      setForgotPasswordMsg('请输入邮箱');
      setForgotPasswordMsgType('error');
      return;
    }
    try {
      await syncForgotPassword(forgotPasswordEmail);
      setForgotPasswordMsg('如果该邮箱已注册，重置链接已发送到服务器日志中');
      setForgotPasswordMsgType('success');
      setForgotPasswordEmail('');
    } catch (err: any) {
      setForgotPasswordMsg(err.message || '请求失败');
      setForgotPasswordMsgType('error');
    }
  };

  const formatTime = (ts: number | null) => {
    if (!ts) return '从未同步';
    return new Date(ts).toLocaleString('zh-CN');
  };

  const styles = {
    container: {
      maxWidth: '600px',
      margin: '0 auto',
      padding: '32px 16px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
      color: '#1a1a2e',
    } as React.CSSProperties,
    title: {
      fontSize: '24px',
      fontWeight: 700,
      marginBottom: '24px',
      color: '#1a73e8',
    } as React.CSSProperties,
    section: {
      background: 'white',
      borderRadius: '12px',
      padding: '24px',
      marginBottom: '20px',
      border: '1px solid #e8eaed',
    } as React.CSSProperties,
    sectionTitle: {
      fontSize: '16px',
      fontWeight: 600,
      marginBottom: '16px',
    } as React.CSSProperties,
    row: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '10px 0',
      borderBottom: '1px solid #f1f3f4',
    } as React.CSSProperties,
    label: {
      fontSize: '14px',
      color: '#3c4043',
    } as React.CSSProperties,
    select: {
      padding: '6px 12px',
      borderRadius: '6px',
      border: '1px solid #dadce0',
      fontSize: '14px',
      outline: 'none',
    } as React.CSSProperties,
    toggle: {
      width: '40px',
      height: '22px',
      borderRadius: '11px',
      border: 'none',
      cursor: 'pointer',
      position: 'relative',
      transition: 'background 0.2s',
    } as React.CSSProperties,
    toggleKnob: {
      width: '18px',
      height: '18px',
      borderRadius: '50%',
      background: 'white',
      position: 'absolute',
      top: '2px',
      left: '2px',
      transition: 'left 0.2s',
    } as React.CSSProperties,
    input: {
      width: '100%',
      padding: '10px 12px',
      border: '1px solid #dadce0',
      borderRadius: '8px',
      fontSize: '14px',
      outline: 'none',
      marginBottom: '12px',
      boxSizing: 'border-box' as const,
    },
    numberInputGroup: {
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
    } as React.CSSProperties,
    numberButton: {
      width: '32px',
      height: '32px',
      border: '1px solid #dadce0',
      borderRadius: '6px',
      background: 'white',
      fontSize: '16px',
      fontWeight: 'bold',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      outline: 'none',
      transition: 'all 0.2s',
    } as React.CSSProperties,
    numberInput: {
      width: '60px',
      height: '32px',
      padding: '0 8px',
      border: '1px solid #dadce0',
      borderRadius: '6px',
      fontSize: '14px',
      outline: 'none',
      textAlign: 'center',
      boxSizing: 'border-box' as const,
    } as React.CSSProperties,
    forgotPasswordLink: {
      display: 'block',
      textAlign: 'center',
      padding: '8px',
      fontSize: '13px',
      color: '#1a73e8',
      cursor: 'pointer',
      background: 'none',
      border: 'none',
    } as React.CSSProperties,
    btn: {
      padding: '10px 20px',
      border: 'none',
      borderRadius: '8px',
      fontSize: '14px',
      fontWeight: 500,
      cursor: 'pointer',
      transition: 'all 0.2s',
    } as React.CSSProperties,
    btnPrimary: {
      background: '#1a73e8',
      color: 'white',
      padding: '10px 20px',
      border: 'none',
      borderRadius: '8px',
      fontSize: '14px',
      fontWeight: 500,
      cursor: 'pointer',
    } as React.CSSProperties,
    btnSecondary: {
      background: '#e8eaed',
      color: '#3c4043',
      padding: '10px 20px',
      border: 'none',
      borderRadius: '8px',
      fontSize: '14px',
      fontWeight: 500,
      cursor: 'pointer',
    } as React.CSSProperties,
    btnDanger: {
      background: '#ea4335',
      color: 'white',
      padding: '10px 20px',
      border: 'none',
      borderRadius: '8px',
      fontSize: '14px',
      fontWeight: 500,
      cursor: 'pointer',
    } as React.CSSProperties,
    msg: {
      fontSize: '13px',
      marginTop: '8px',
    } as React.CSSProperties,
    btnRow: {
      display: 'flex',
      gap: '8px',
      marginTop: '8px',
    } as React.CSSProperties,
  };

  return (
    <div style={styles.container}>
      <h1 style={styles.title}>TPPass 设置</h1>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>安全设置</h2>

        <div style={styles.row}>
          <span style={styles.label}>浏览器关闭后锁定</span>
          <button
            style={{
              ...styles.toggle,
              background: settings.autoLockOnBrowserClose ? '#1a73e8' : '#dadce0',
            }}
            onClick={() => setSettings({ ...settings, autoLockOnBrowserClose: !settings.autoLockOnBrowserClose })}
          >
            <div
              style={{
                ...styles.toggleKnob,
                left: settings.autoLockOnBrowserClose ? '20px' : '2px',
              }}
            />
          </button>
        </div>

        <div style={styles.row}>
          <span style={styles.label}>启用闲置自动锁定</span>
          <button
            style={{
              ...styles.toggle,
              background: settings.autoLockEnabled ? '#1a73e8' : '#dadce0',
            }}
            onClick={() => setSettings({ ...settings, autoLockEnabled: !settings.autoLockEnabled })}
          >
            <div
              style={{
                ...styles.toggleKnob,
                left: settings.autoLockEnabled ? '20px' : '2px',
              }}
            />
          </button>
        </div>

        <div style={styles.row}>
          <span style={styles.label}>闲置锁定时间（分钟）</span>
          <div style={styles.numberInputGroup}>
            <button
              style={styles.numberButton}
              onClick={() => setSettings({ ...settings, autoLockMinutes: Math.max(0, settings.autoLockMinutes - 1) })}
              disabled={!settings.autoLockEnabled}
            >
              -
            </button>
            <input
              type="number"
              min="0"
              style={styles.numberInput}
              value={settings.autoLockMinutes}
              onChange={(e) => setSettings({ ...settings, autoLockMinutes: parseInt(e.target.value) || 0 })}
              disabled={!settings.autoLockEnabled}
              placeholder="0"
            />
            <button
              style={styles.numberButton}
              onClick={() => setSettings({ ...settings, autoLockMinutes: settings.autoLockMinutes + 1 })}
              disabled={!settings.autoLockEnabled}
            >
              +
            </button>
          </div>
        </div>

        <button style={{ ...styles.btnPrimary, marginTop: '16px' }} onClick={handleSave}>
          {saved ? '已保存 ✓' : '保存设置'}
        </button>
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>自动填充设置</h2>

        <div style={styles.row}>
          <span style={styles.label}>自动填充</span>
          <button
            style={{
              ...styles.toggle,
              background: settings.autoFillEnabled ? '#1a73e8' : '#dadce0',
            }}
            onClick={() => setSettings({ ...settings, autoFillEnabled: !settings.autoFillEnabled })}
          >
            <div
              style={{
                ...styles.toggleKnob,
                left: settings.autoFillEnabled ? '20px' : '2px',
              }}
            />
          </button>
        </div>

        <div style={styles.row}>
          <span style={styles.label}>自动捕获登录凭据</span>
          <button
            style={{
              ...styles.toggle,
              background: settings.autoCaptureEnabled ? '#1a73e8' : '#dadce0',
            }}
            onClick={() => setSettings({ ...settings, autoCaptureEnabled: !settings.autoCaptureEnabled })}
          >
            <div
              style={{
                ...styles.toggleKnob,
                left: settings.autoCaptureEnabled ? '20px' : '2px',
              }}
            />
          </button>
        </div>

        <button style={{ ...styles.btnPrimary, marginTop: '16px' }} onClick={handleSave}>
          {saved ? '已保存 ✓' : '保存设置'}
        </button>
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>云同步</h2>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', color: '#5f6368', display: 'block', marginBottom: '4px' }}>同步服务器地址</label>
          <input
            type="text"
            style={styles.input}
            value={syncServerUrl}
            onChange={(e) => setSyncServerUrlState(e.target.value)}
            onBlur={() => setSyncServerUrl(syncServerUrl)}
            placeholder="http://localhost:3000"
          />
        </div>

        {syncStatus?.connected ? (
          <div>
            <div style={{ marginBottom: '12px', padding: '10px 14px', background: '#e6f4ea', borderRadius: '8px', fontSize: '13px' }}>
              <div style={{ fontWeight: 500, color: '#137333' }}>已连接</div>
              <div style={{ color: '#3c4043', marginTop: '4px' }}>邮箱：{syncStatus.email}</div>
              <div style={{ color: '#5f6368', marginTop: '2px' }}>上次同步：{formatTime(syncStatus.lastSyncAt)}</div>
            </div>
            <div style={styles.btnRow}>
              <button style={styles.btnPrimary} onClick={handleSyncUpload} disabled={syncing}>
                {syncing ? '同步中...' : '上传密码库'}
              </button>
              <button style={styles.btnSecondary} onClick={handleSyncDownload} disabled={syncing}>
                {syncing ? '同步中...' : '下载密码库'}
              </button>
              <button style={styles.btnDanger} onClick={handleSyncLogout}>
                退出
              </button>
            </div>
          </div>
        ) : (
          <div>
            <input
              type="email"
              style={styles.input}
              placeholder="邮箱"
              value={syncEmail}
              onChange={(e) => setSyncEmail(e.target.value)}
            />
            <input
              type="password"
              style={styles.input}
              placeholder="密码（至少8位）"
              value={syncPassword}
              onChange={(e) => setSyncPassword(e.target.value)}
            />
            <div style={styles.btnRow}>
              <button style={styles.btnPrimary} onClick={handleSyncLogin}>登录</button>
              <button style={styles.btnSecondary} onClick={handleSyncRegister}>注册</button>
            </div>
            {!showForgotPassword && (
              <button style={styles.forgotPasswordLink} onClick={() => setShowForgotPassword(true)}>
                忘记密码？
              </button>
            )}
            {showForgotPassword && (
              <div style={{ marginTop: '12px' }}>
                <input
                  type="email"
                  style={styles.input}
                  placeholder="输入注册邮箱"
                  value={forgotPasswordEmail}
                  onChange={(e) => setForgotPasswordEmail(e.target.value)}
                />
                <div style={styles.btnRow}>
                  <button style={styles.btnPrimary} onClick={handleForgotPassword}>发送重置链接</button>
                  <button style={styles.btnSecondary} onClick={() => setShowForgotPassword(false)}>取消</button>
                </div>
                {forgotPasswordMsg && (
                  <p style={{ ...styles.msg, color: forgotPasswordMsgType === 'error' ? '#ea4335' : '#34a853' }}>
                    {forgotPasswordMsg}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {syncMsg && (
          <p style={{ ...styles.msg, color: syncMsgType === 'error' ? '#ea4335' : '#34a853' }}>
            {syncMsg}
          </p>
        )}
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>修改主密码</h2>
        <input
          type="password"
          style={styles.input}
          placeholder="当前主密码"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
        />
        <input
          type="password"
          style={styles.input}
          placeholder="新主密码（至少8位）"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <input
          type="password"
          style={styles.input}
          placeholder="确认新主密码"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        <button style={styles.btnPrimary} onClick={handleChangePassword}>
          修改主密码
        </button>
        {passwordMsg && (
          <p style={{ ...styles.msg, color: passwordMsgType === 'error' ? '#ea4335' : '#34a853' }}>
            {passwordMsg}
          </p>
        )}
      </div>
    </div>
  );
};

export default App;
