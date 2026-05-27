# TPPass 部署指南

本文档详细说明如何部署 TPPass 密码管理器 Chrome 扩展和可选的后端同步服务。

---

## 目录

1. [Chrome 扩展部署](#1-chrome-扩展部署)
   - [方式一：开发者模式加载（开发/测试）](#11-开发者模式加载开发测试)
   - [方式二：打包发布到 Chrome 应用商店](#12-打包发布到-chrome-应用商店)
   - [方式三：企业内部部署](#13-企业内部部署)
2. [同步服务器部署](#2-同步服务器部署)
   - [方式一：本地部署](#21-本地部署)
   - [方式二：生产服务器部署](#22-生产服务器部署)
   - [方式三：Docker 部署（推荐）](#23-docker-部署推荐)
   - [方式四：云平台部署](#24-云平台部署)
3. [配置与安全](#3-配置与安全)
4. [监控与运维](#4-监控与运维)

---

## 1. Chrome 扩展部署

### 1.1 开发者模式加载（开发/测试）

适合开发调试、个人使用，无需发布到商店。

```bash
# 1. 构建扩展
cd tppass
npm install
npm run build

# 2. 产物在 dist/ 目录
ls dist/
```

**加载步骤：**

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`
2. 开启右上角 **「开发者模式」**（右上角开关）
3. 点击 **「加载已解压的扩展程序」**
4. 选择项目根目录下的 `dist/` 文件夹
5. 扩展图标将出现在浏览器工具栏

**验证：**
- 点击扩展图标，应出现 TPPass 弹窗
- 首次使用需创建主密码
- 右键输入框，应出现 "TPPass - 自动填充"

**更新流程：**
```bash
npm run build               # 重新构建
# 然后回到 chrome://extensions/，点击 TPPass 卡片上的 🔄 刷新按钮
```

---

### 1.2 打包发布到 Chrome 应用商店

适合公开发布，供所有 Chrome 用户安装。

#### 前置准备

- Google 开发者账号（一次性注册费 $5）
- 访问 [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/)
- 创建项目和上传

#### 步骤

```bash
# 1. 生成签名用的 .pem 私钥（仅首次需要）
openssl genrsa -out tppass.pem 2048
```

**注意：** 这个 `.pem` 文件是扩展的身份凭证，**务必妥善保管**，丢失后无法更新已发布的扩展。

```bash
# 2. 生产构建（确保版本号已更新）
npm run build

# 3. 打包 .zip 文件
cd dist
zip -r ../tppass-release.zip ./*
cd ..
```

**上传到商店：**

1. 登录 [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/)
2. 点击 **「New item」**（新商品）
3. 上传 `tppass-release.zip`
4. 填写以下信息：
   - **名称**：TPPass - 密码管理器
   - **描述**：安全可靠的密码管理器，AES-256-GCM 加密，支持自动填充和云同步
   - **类别**：Productivity
   - **语言**：中文（简体）
   - **图标**：上传 128x128 PNG 图标（使用项目中的 `icons/icon128.png`）
5. 上传截图（至少 1 张 1280x800 或 640x400 的截图）
6. 选择可见范围：公开 / 不公开列出（仅链接可访问）/ 仅供测试人员使用
7. 点击 **「Submit for review」**（提交审核）

**审核时间：** 通常 1-3 个工作日。

#### 版本更新流程

每次更新扩展时需要：

1. 更新 `manifest.json` 中的 `version` 字段
2. 重新构建：`npm run build`
3. 重新打包：`cd dist && zip -r ../tppass-release-v2.zip ./*`
4. 上传到商店 → 提交审核

---

### 1.3 企业内部部署

适合企业内部 IT 管理员批量部署到公司员工的 Chrome。

#### 方式 A：使用组策略强制安装

1. 将打包后的 `.zip` 解压到内部服务器或共享文件夹
2. 创建 Chrome 组策略配置文件：

```xml
<!-- policy.xml -->
<?xml version="1.0" encoding="utf-8"?>
<policy>
  <ExtensionInstallForcelist>
    <entry>
      <string>your_extension_id</string>
      <string>https://your-internal-server.com/tppass.crx</string>
    </entry>
  </ExtensionInstallForcelist>
</policy>
```

3. 通过 Windows 组策略管理控制台部署

#### 方式 B：使用 Chrome 管理控制台（Google Workspace）

1. 登录 [Google Admin Console](https://admin.google.com/)
2. 设备 → Chrome → 应用 → 扩展程序
3. 添加扩展 → 上传 `.crx` 文件
4. 配置强制安装策略

---

## 2. 同步服务器部署

### 2.1 本地部署

开发测试使用，最简单快捷。

#### 前提条件

- Node.js 18+
- npm

#### 步骤

```bash
# 1. 进入服务端目录
cd tppass-server

# 2. 安装依赖
npm install

# 3. 设置环境变量（可选，有默认值）
set PORT=3000
set JWT_SECRET=your-secret-key-change-me

# 4. 启动服务
npm start
# 输出: TPPass Sync Server running on http://localhost:3000

# 5. 验证服务
curl http://localhost:3000/api/health
# 输出: {"status":"ok","timestamp":1234567890}
```

数据库文件会自动创建在 `tppass-server/data/tppass.db`。

#### 配置 Chrome 扩展连接本地服务器

1. 打开 TPPass 设置页面（右键扩展图标 → 选项）
2. 在「云同步」部分，同步服务器地址填入 `http://localhost:3000`
3. 注册账号 → 登录 → 上传密码库

---

### 2.2 生产服务器部署

适合有 Linux 服务器的场景。

#### 前置条件

- Linux 服务器（Ubuntu 22.04 LTS 推荐）
- Node.js 18+（推荐使用 nvm 安装）
- Nginx（反向代理）
- PM2（进程管理）
- 域名（可选，推荐使用）

#### 步骤

```bash
# 1. 安装 Node.js (使用 nvm)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 20

# 2. 安装 PM2
npm install -g pm2

# 3. 上传代码到服务器
# 使用 scp / rsync / git clone 将 tppass-server/ 目录上传到服务器
scp -r tppass-server/ user@your-server:/opt/tppass-server/

# 4. 安装依赖
cd /opt/tppass-server
npm install --production

# 5. 创建环境变量配置
cat > .env << 'EOF'
PORT=3000
JWT_SECRET=your-strong-secret-key-here
EOF

# 6. 使用 PM2 启动
pm2 start index.js --name tppass-server
pm2 save
pm2 startup  # 设置开机自启

# 7. 验证
curl http://localhost:3000/api/health
```

#### Nginx 反向代理配置（推荐）

```nginx
# /etc/nginx/sites-available/tppass.sync.yourdomain.com
server {
    listen 80;
    server_name tppass.sync.yourdomain.com;

    # 申请 SSL 证书后改成 443
    # listen 443 ssl;
    # ssl_certificate /etc/letsencrypt/live/tppass.sync.yourdomain.com/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/tppass.sync.yourdomain.com/privkey.pem;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
# 启用站点
sudo ln -s /etc/nginx/sites-available/tppass.sync.yourdomain.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

#### 申请 SSL 证书（使用 Certbot）

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d tppass.sync.yourdomain.com
```

---

### 2.3 Docker 部署（推荐）

适合追求标准化部署的场景。

#### 创建 Dockerfile

```dockerfile
# tppass-server/Dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

EXPOSE 3000

VOLUME [ "/app/data" ]

CMD ["node", "index.js"]
```

#### 创建 docker-compose.yml

```yaml
# tppass-server/docker-compose.yml
version: '3.8'

services:
  tppass-server:
    build: .
    container_name: tppass-server
    restart: always
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - JWT_SECRET=your-strong-secret-key-here-must-change
    volumes:
      - ./data:/app/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

```bash
# 启动服务
cd tppass-server
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

#### Docker 全套部署（含 Nginx + SSL）

```yaml
# docker-compose.yml（完整版）
version: '3.8'

services:
  tppass-server:
    build: .
    container_name: tppass-server
    restart: always
    expose:
      - "3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - JWT_SECRET=${JWT_SECRET}
    volumes:
      - ./data:/app/data

  nginx:
    image: nginx:alpine
    container_name: tppass-nginx
    restart: always
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf
      - ./ssl:/etc/nginx/ssl
      - ./data/certbot/www:/var/www/certbot
    depends_on:
      - tppass-server
```

---

### 2.4 云平台部署

#### 部署到 Railway（推荐，有免费额度）

1. 将 `tppass-server/` 目录推送到 GitHub 仓库
2. 登录 [Railway](https://railway.app/)
3. 点击 **New Project** → **Deploy from GitHub repo**
4. 选择你的仓库
5. 在 Variables 中添加：
   - `JWT_SECRET`：你的密钥
6. 自动部署完成，Railway 会提供域名

#### 部署到 Render

1. 推送到 GitHub
2. 登录 [Render](https://render.com/)
3. **New** → **Web Service**
4. 连接你的 GitHub 仓库
5. 设置：
   - **Name**：tppass-server
   - **Root Directory**：tppass-server
   - **Build Command**：`npm install`
   - **Start Command**：`node index.js`
6. 在 Environment Variables 中添加 `JWT_SECRET`
7. 点击 **Create Web Service**

#### 部署到阿里云/腾讯云

```bash
# 使用 Docker 一键部署（以阿里云 ECS 为例）
ssh root@your-ecs-ip

# 安装 Docker
curl -fsSL https://get.docker.com | sh
systemctl enable docker

# 上传代码
mkdir -p /opt/tppass-server
cd /opt/tppass-server

# 创建 docker-compose.yml（如上）
# 启动
docker-compose up -d

# 配置安全组：开放 80/443 端口
```

---

## 3. 配置与安全

### 环境变量说明

| 变量 | 默认值 | 说明 | 是否必须 |
|------|--------|------|:--------:|
| `PORT` | `3000` | 服务监听端口 | ❌ |
| `JWT_SECRET` | `tppass-sync-secret-change-in-production` | JWT 签名密钥，**生产环境必须修改** | ✅ |
| `NODE_ENV` | `development` | 运行环境 | ❌ |
| `SERVER_URL` | `http://localhost:3000` | 服务器 URL（用于生成密码重置链接） | ❌ |
| `SMTP_HOST` | - | SMTP 服务器地址（配置后启用邮件发送） | ❌ |
| `SMTP_PORT` | - | SMTP 端口（465=SSL, 587=TLS） | ❌ |
| `SMTP_USER` | - | 发件人邮箱账号 | ❌ |
| `SMTP_PASS` | - | 邮箱密码/授权码 | ❌ |
| `SMTP_FROM` | `noreply@tppass.local` | 发件人显示地址 | ❌ |

### 安全建议

1. **JWT_SECRET**：使用以下命令生成强密钥
   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```

2. **HTTPS**：生产环境务必使用 HTTPS，防止中间人攻击

3. **数据库安全**：
   ```bash
   # 数据库文件默认在 tppass-server/data/tppass.db
   # 建议定期备份
   cp data/tppass.db data/tppass.db.$(date +%Y%m%d)
   ```

4. **限流防护**：生产环境建议增加 Rate Limiting
   ```bash
   npm install express-rate-limit
   ```

5. **防火墙配置**：
   ```bash
   # 仅允许 Nginx 访问 Node.js 端口
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw deny 3000/tcp  # 禁止直接访问 Node.js
   ```

6. **邮件发送配置（可选）**：
   ```bash
   # 安装 nodemailer 依赖
   npm install nodemailer
   
   # 在 .env 文件中配置 SMTP
   SMTP_HOST=smtp.yourdomain.com
   SMTP_PORT=465
   SMTP_USER=your-email@yourdomain.com
   SMTP_PASS=your-email-password
   SERVER_URL=https://tppass.sync.yourdomain.com
   ```
   - 如果不配置 SMTP，密码重置链接会输出到服务器控制台
   - 配置后会使用真实邮件发送重置链接

### Chrome 扩展配置

扩展本身为零配置部署。同步服务器地址可在设置页面修改：

```
默认连接: http://localhost:3000
生产环境: https://tppass.sync.yourdomain.com
```

---

## 4. 监控与运维

### 健康检查

```bash
# 服务器健康检查
curl https://tppass.sync.yourdomain.com/api/health
# 预期: {"status":"ok","timestamp":...}
```

### PM2 常用命令

```bash
# 查看状态
pm2 status

# 查看日志
pm2 logs tppass-server

# 重启
pm2 restart tppass-server

# 监控资源
pm2 monit
```

### 数据库维护

```bash
# 备份数据库
cp tppass-server/data/tppass.db tppass-server/data/tppass.db.$(date +%Y%m%d)

# 查看数据库大小
ls -lh tppass-server/data/tppass.db

# 数据库迁移（如果需要）
node tppass-server/migrate.js
```

### 扩展更新流程

```bash
# 1. 更新代码
git pull

# 2. 重新构建
npm install
npm run build

# 3. 重新加载扩展
# chrome://extensions/ → 点击 🔄

# 如果是商店发布版本，重新打包上传
cd dist && zip -r ../tppass-release-v2.zip ./*
```

---

## 5. 故障排查

### 扩展加载失败

| 问题 | 解决方案 |
|------|---------|
| "Manifest version 3 requires..." | 确保 Chrome 88+ |
| 图标不显示 | 检查 manifest.json 中图标路径是否正确 |
| Popup 空白 | 查看 popup → 右键 → 检查（打开 DevTools） |

### 同步服务器连接失败

```bash
# 1. 检查服务是否运行
curl http://localhost:3000/api/health

# 2. 检查端口是否开放
ss -tlnp | grep 3000

# 3. 检查防火墙
sudo ufw status

# 4. 检查 Nginx 日志
sudo tail -f /var/log/nginx/error.log

# 5. 检查 PM2 日志
pm2 logs tppass-server --lines 50
```

### 常见错误

| 错误信息 | 原因 | 解决方案 |
|---------|------|---------|
| `ECONNREFUSED` | 服务器未启动 | 检查服务状态 |
| `CERT_HAS_EXPIRED` | SSL 证书过期 | 更新证书 |
| `401 Unauthorized` | Token 过期 | 重新登录 |
| `SQLITE_CORRUPT` | 数据库损坏 | 从备份恢复 |
