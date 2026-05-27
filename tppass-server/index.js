import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { createUser, findUserByEmail, findUserById, saveVault, getVault, updatePassword, createResetToken, findResetToken, removeResetToken } from './db.js';

// 检查是否配置了 SMTP
const hasSMTPConfig = process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER && process.env.SMTP_PASS;

// 如果配置了 SMTP，初始化邮件发送器
let transporter = null;
if (hasSMTPConfig) {
  try {
    const nodemailer = await import('nodemailer');
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT),
      secure: parseInt(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    console.log('✅ SMTP 邮件发送已配置');
  } catch (err) {
    console.error('❌ SMTP 配置失败，将使用控制台输出:', err);
  }
}

async function sendResetEmail(email, token) {
  const resetUrl = `${process.env.SERVER_URL || 'http://localhost:3000'}/reset-password?token=${token}`;
  
  if (transporter) {
    // 使用真实 SMTP 发送邮件
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || 'noreply@tppass.local',
        to: email,
        subject: 'TPPass - 密码重置',
        text: `请点击以下链接重置您的 TPPass 密码：\n${resetUrl}\n\n如果您没有请求密码重置，请忽略此邮件。`,
        html: `<p>请点击以下链接重置您的 TPPass 密码：</p><p><a href="${resetUrl}" target="_blank">${resetUrl}</a></p><p>如果您没有请求密码重置，请忽略此邮件。</p>`
      });
      console.log(`✉️ 密码重置邮件已发送到: ${email}`);
    } catch (err) {
      console.error('❌ 发送邮件失败:', err);
      // 发送失败时降级到控制台输出
      fallbackToConsole(email, resetUrl);
    }
  } else {
    // 未配置 SMTP，使用控制台输出
    fallbackToConsole(email, resetUrl);
  }
}

function fallbackToConsole(email, resetUrl) {
  console.log(`\n=== 密码重置邮件 ===`);
  console.log(`收件人: ${email}`);
  console.log(`重置链接: ${resetUrl}`);
  console.log(`请复制此链接到浏览器中以重置密码\n`);
}

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'tppass-sync-secret-change-in-production';

app.use(cors());
app.use(express.json());

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未授权' });
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch {
    return res.status(401).json({ error: 'Token 无效或已过期' });
  }
}

app.post('/api/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '邮箱和密码不能为空' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: '密码至少需要8位' });
    }

    const existing = findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: '该邮箱已注册' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const userId = createUser(email, passwordHash);

    const token = jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '30d' });

    res.json({ success: true, data: { token, userId, email } });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: '注册失败' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '邮箱和密码不能为空' });
    }

    const user = findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: '邮箱或密码错误' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: '邮箱或密码错误' });
    }

    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' });

    res.json({ success: true, data: { token, userId: user.id, email: user.email } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: '登录失败' });
  }
});

app.get('/api/me', authMiddleware, (req, res) => {
  const user = findUserById(req.userId);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }
  res.json({ success: true, data: { userId: user.id, email: user.email } });
});

app.put('/api/vault', authMiddleware, (req, res) => {
  try {
    const { salt, iv, data, version } = req.body;

    if (!data) {
      return res.status(400).json({ error: '密码库数据不能为空' });
    }

    saveVault(req.userId, { salt: salt || '', iv: iv || '', data, version: version || 1 });

    res.json({ success: true, message: '同步成功' });
  } catch (err) {
    console.error('Save vault error:', err);
    res.status(500).json({ error: '保存密码库失败' });
  }
});

app.get('/api/vault', authMiddleware, (req, res) => {
  try {
    const vault = getVault(req.userId);
    if (!vault) {
      return res.json({ success: true, data: null });
    }

    res.json({
      success: true,
      data: {
        salt: vault.salt,
        iv: vault.iv,
        data: vault.data,
        version: vault.version,
        updatedAt: vault.updated_at * 1000,
      },
    });
  } catch (err) {
    console.error('Get vault error:', err);
    res.status(500).json({ error: '获取密码库失败' });
  }
});

app.post('/api/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: '邮箱不能为空' });
    }

    const user = findUserByEmail(email);
    if (!user) {
      return res.json({ success: true, message: '如果该邮箱已注册，将发送重置链接' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;

    createResetToken(user.id, token, expiresAt);
    sendResetEmail(email, token);

    res.json({ success: true, message: '如果该邮箱已注册，将发送重置链接' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: '请求失败' });
  }
});

app.post('/api/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ error: '参数不完整' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: '新密码至少需要8位' });
    }

    const resetToken = findResetToken(token);
    if (!resetToken) {
      return res.status(400).json({ error: '重置链接无效或已过期' });
    }

    const user = findUserById(resetToken.user_id);
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    updatePassword(user.id, passwordHash);
    removeResetToken(token);

    res.json({ success: true, message: '密码重置成功' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: '重置失败' });
  }
});

app.get('/reset-password', (req, res) => {
  const { token } = req.query;
  res.send(`
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>重置密码 - TPPass</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .container {
          background: white;
          border-radius: 16px;
          padding: 40px;
          max-width: 400px;
          width: 100%;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        }
        h1 {
          font-size: 24px;
          margin-bottom: 8px;
          color: #1a1a2e;
        }
        .subtitle {
          color: #666;
          margin-bottom: 24px;
          font-size: 14px;
        }
        .form-group {
          margin-bottom: 16px;
        }
        label {
          display: block;
          margin-bottom: 6px;
          font-size: 14px;
          color: #333;
          font-weight: 500;
        }
        input {
          width: 100%;
          padding: 12px 16px;
          border: 2px solid #e8eaed;
          border-radius: 8px;
          font-size: 16px;
          transition: border-color 0.2s;
        }
        input:focus {
          outline: none;
          border-color: #667eea;
        }
        .btn {
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.2s, box-shadow 0.2s;
        }
        .btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
        }
        .btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
          transform: none;
        }
        .message {
          padding: 12px;
          border-radius: 8px;
          margin-bottom: 16px;
          font-size: 14px;
        }
        .message.error {
          background: #fce8e6;
          color: #c5221f;
        }
        .message.success {
          background: #e6f4ea;
          color: #137333;
        }
        .hint {
          font-size: 12px;
          color: #666;
          margin-top: 4px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>重置密码</h1>
        <p class="subtitle">请输入您的新密码</p>
        
        <div id="message"></div>
        
        <form id="resetForm">
          <input type="hidden" id="token" value="${token || ''}">
          
          <div class="form-group">
            <label for="newPassword">新密码</label>
            <input type="password" id="newPassword" placeholder="至少8位" minlength="8" required>
          </div>
          
          <div class="form-group">
            <label for="confirmPassword">确认密码</label>
            <input type="password" id="confirmPassword" placeholder="再次输入新密码" minlength="8" required>
            <p class="hint" id="hint"></p>
          </div>
          
          <button type="submit" class="btn" id="submitBtn">重置密码</button>
        </form>
      </div>
      
      <script>
        const form = document.getElementById('resetForm');
        const messageDiv = document.getElementById('message');
        const submitBtn = document.getElementById('submitBtn');
        const hint = document.getElementById('hint');
        const token = document.getElementById('token').value;
        
        if (!token) {
          messageDiv.innerHTML = '<div class="message error">重置链接无效，缺少令牌</div>';
          submitBtn.disabled = true;
        }
        
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          
          const newPassword = document.getElementById('newPassword').value;
          const confirmPassword = document.getElementById('confirmPassword').value;
          
          if (newPassword !== confirmPassword) {
            messageDiv.innerHTML = '<div class="message error">两次输入的密码不一致</div>';
            return;
          }
          
          if (newPassword.length < 8) {
            messageDiv.innerHTML = '<div class="message error">密码至少需要8位</div>';
            return;
          }
          
          submitBtn.disabled = true;
          submitBtn.textContent = '重置中...';
          
          try {
            const res = await fetch('/api/reset-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token, newPassword })
            });
            
            const data = await res.json();
            
            if (res.ok) {
              messageDiv.innerHTML = '<div class="message success">密码重置成功！请返回登录页面使用新密码登录。</div>';
              form.style.display = 'none';
            } else {
              messageDiv.innerHTML = '<div class="message error">' + (data.error || '重置失败') + '</div>';
              submitBtn.disabled = false;
              submitBtn.textContent = '重置密码';
            }
          } catch (err) {
            messageDiv.innerHTML = '<div class="message error">网络错误，请稍后重试</div>';
            submitBtn.disabled = false;
            submitBtn.textContent = '重置密码';
          }
        });
        
        document.getElementById('confirmPassword').addEventListener('input', (e) => {
          const pw = document.getElementById('newPassword').value;
          const cp = e.target.value;
          if (cp && pw !== cp) {
            hint.textContent = '两次输入的密码不一致';
            hint.style.color = '#ea4335';
          } else {
            hint.textContent = '';
          }
        });
      </script>
    </body>
    </html>
  `);
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`TPPass Sync Server running on http://localhost:${PORT}`);
});
