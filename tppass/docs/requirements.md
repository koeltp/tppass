# TPPass - 密码管理器 Chrome 扩展 需求文档

> 技术栈：React 18 + TypeScript + Vite + @crxjs/vite-plugin + Web Crypto API  
> 更新日期：2026-05-27（已实现）

---

## 一、产品功能需求

### 1. 核心功能 ✅

| 功能 | 状态 | 说明 |
|------|:----:|------|
| **主密码（Master Password）** | ✅ | 用户设置一个主密码，用于加解密整个密码库 |
| **密码库（Vault）** | ✅ | 加密存储所有网站账号密码，支持增删改查 |
| **自动填充（Auto-fill）** | ✅ | 检测网页中的登录表单，自动填入用户名和密码 |
| **自动捕获（Auto-capture）** | ✅ | 监听表单提交事件，捕获登录凭据 |
| **密码生成器** | ✅ | 一键生成高强度随机密码，可配置长度(8-64)、字符类型 |

### 2. 安全相关 ✅

| 功能 | 状态 | 说明 |
|------|:----:|------|
| **AES-256-GCM 加密** | ✅ | 使用浏览器原生 Web Crypto API |
| **PBKDF2 密钥派生** | ✅ | 60万次 SHA-256 迭代，抗暴力破解 |
| **SHA-256 密码哈希** | ✅ | 用于快速验证主密码正确性 |
| **自动锁定** | ✅ | 1/5/15/30/60 分钟可配置 |
| **安全笔记** | ✅ | 支持加密存储备注信息 |
| **主密码修改** | ✅ | 用旧密码解密后用新密码重新加密 |

### 3. 用户体验 ✅

| 功能 | 状态 | 说明 |
|------|:----:|------|
| **Popup 弹窗界面** | ✅ | React 实现，5 个视图切换 |
| **右键菜单** | ✅ | 输入框内右键 → "TPPass - 自动填充" |
| **站点匹配** | ✅ | 基于 hostname 智能匹配 |
| **密码强度检测** | ✅ | 实时显示 4 级强度（弱/中等/强/非常强） |
| **搜索** | ✅ | 全文搜索（名称/用户名/URL） |
| **设置页面** | ✅ | 独立 Options 页面 |

### 4. 进阶功能 ✅

| 功能 | 状态 | 说明 |
|------|:----:|------|
| **云同步** | ✅ | 多设备同步密码库，支持注册/登录/密码找回 |
| **密码找回** | ✅ | 云同步密码可通过邮箱重置 |
| **二次验证（2FA）** | ⬜ | 支持 TOTP 两步验证码生成 |
| **密码分享** | ⬜ | 安全地分享密码给其他用户 |
| **多账号切换** | ✅ | 同一网站有多个账号时可选择填充 |
| **暗黑模式** | ⬜ | 支持明亮/暗黑主题切换 |

---

## 二、实际项目结构

```
tppass/
├── manifest.json                    # Chrome 扩展 Manifest V3 配置
├── package.json                     # 项目依赖 (React 18, Vite 5, TypeScript 5)
├── vite.config.ts                   # Vite + @crxjs/vite-plugin 构建配置
├── tsconfig.json                    # TypeScript 严格模式配置
├── .gitignore
├── icons/                           # 扩展图标 (16/48/128 px PNG)
├── public/icons/                    # 原始 SVG + 生成的 PNG
├── scripts/
│   └── generate-icons.mjs           # PNG 图标生成脚本
├── docs/
│   └── requirements.md              # 本文档
└── src/
    ├── vite-env.d.ts                # Vite 类型声明
    ├── types/
    │   └── index.ts                 # 核心类型定义
    ├── lib/
    │   ├── crypto.ts                # 🔐 加密/解密（AES-256-GCM + PBKDF2）
    │   ├── vault.ts                 # 📚 密码库管理层（CRUD + 加密封装）
    │   ├── password-gen.ts          # 🎲 密码生成器 + 强度检测
    │   ├── url-matcher.ts           # 🔗 URL 匹配工具
    │   └── messages.ts              # 📨 消息类型常量（24 种消息类型）
    ├── background/
    │   └── service-worker.ts        # ⚙️ Service Worker（所有后台逻辑）
    ├── content/
    │   ├── index.ts                 # 🖥️ Content Script 入口
    │   └── form-detector.ts         # 🔍 表单智能检测引擎
    ├── popup/
    │   ├── index.html               # Popup HTML 入口
    │   ├── main.tsx                 # React 挂载入口
    │   ├── App.tsx                  # 🎨 主组件（5 视图：解锁/列表/编辑/添加/生成器）
    │   ├── api.ts                   # 🔌 Popup ↔ Background 通信层
    │   └── styles.css               # Popup 样式
    └── options/
        ├── index.html               # Options HTML 入口
        ├── main.tsx                 # React 挂载入口
        ├── App.tsx                  # ⚙️ 设置页面
        └── api.ts                   # 🔌 Options ↔ Background 通信层
```

---

## 三、技术实现细节

### 3.1 加密方案

```
主密码 ──PBKDF2(SHA-256, 60万次迭代)──> AES-256-GCM 密钥
                                              │
                  密码库 JSON ──── AES-256-GCM 加密 ────> 密文
                        │                                   │
                    随机 Salt (32字节)                随机 IV (12字节)
```

- **加密算法**：AES-256-GCM（AEAD，同时保证机密性和完整性）
- **密钥派生**：PBKDF2，60万次 SHA-256 迭代，随机 32 字节 Salt
- **初始向量**：每次加密生成随机 12 字节 IV
- **存储格式**：所有数据以 **Hex 字符串** 形式存储至 `chrome.storage.local`
- **存储键**：`tppass_encrypted_vault`（密文）、`tppass_password_hash`（SHA-256 哈希）、`tppass_settings`

### 3.2 密码库数据结构

```typescript
// 加密前（明文 JSON）
interface Vault {
  entries: VaultEntry[];
  version: number;
}

interface VaultEntry {
  id: string;          // UUID
  url: string;         // 网站 URL
  name: string;        // 显示名称
  username: string;    // 用户名
  password: string;    // 密码
  notes: string;       // 备注
  createdAt: number;   // 创建时间戳
  updatedAt: number;   // 更新时间戳
}

// 加密后（存储格式）
interface EncryptedVault {
  salt: string;        // PBKDF2 Salt (Hex)
  iv: string;          // AES IV (Hex)
  data: string;        // AES 密文 (Hex)
}
```

### 3.3 表单检测引擎

采用**多选择器策略**，针对用户名/密码/提交按钮分别维护一组 CSS 选择器：

- **用户名选择器（30+）**：覆盖 `input[type="email"]`、`input[name="username"]`、`input[autocomplete="username"]`、`placeholder` 中文/英文关键词等
- **密码选择器**：`input[type="password"]`、`autocomplete="current-password"` 等
- **提交按钮选择器**：`button[type="submit"]`、`input[type="submit"]`、aria-label 匹配等

**表单分类逻辑**：
- 检测表单文本内容中是否包含 "sign up/register/注册" 等关键词，区分登录表单和注册表单
- 自动过滤不可见元素（`display:none`、`visibility:hidden`、零宽高）

### 3.4 消息通信架构

```
 Popup / Options          Background (Service Worker)       Content Script
      │                          │                              │
      ├── unlock ───────────────>│                              │
      │<── success ──────────────┤                              │
      │                          │                              │
      ├── get_entries ──────────>│                              │
      │                          ├── 解密密码库                  │
      │<── entries[] ────────────┤                              │
      │                          │                              │
      │                          │<── autofill ─────────────────┤
      │                          ├── get_entries_by_url ───────>│
      │                          ├── 返回匹配条目               >│
      │                          │                              │
                                  ├── contextMenus ─────────────┤（右键菜单）
```

24 种消息类型定义在 [messages.ts](file:///d:/work/prod/tppass/src/lib/messages.ts)，所有通信通过 `chrome.runtime.sendMessage` 实现。

### 3.5 Popup 视图状态机

```
           ┌────────────┐
   启动 ──>│  unlock    │  (解锁 / 创建密码库)
           └─────┬──────┘
                 │ 验证通过
                 v
           ┌────────────┐
   ┌───────│   vault    │  (密码列表 + 搜索)
   │       └──┬───┬───┬─┘
   │          │   │   │
   │   ┌──────┘   │   └──────────┐
   │   v          v              v
   │ ┌────┐   ┌──────┐     ┌───────────┐
   │ │add │   │ edit │     │ generator │  (密码生成器)
   │ └──┬─┘   └──┬───┘     └─────┬─────┘
   │    │        │               │
   │    └────────┴───────────────┘
   │              │ 保存
   └──────────────┘
```

### 3.6 设置项

| 设置项 | 默认值 | 说明 |
|--------|--------|------|
| `autoLockOnBrowserClose` | `false` | 浏览器关闭后锁定密码库 |
| `autoLockEnabled` | `false` | 是否启用闲置自动锁定 |
| `autoLockMinutes` | `0` | 闲置锁定时间（分钟），0=不锁定 |
| `autoFillEnabled` | `true` | 是否启用自动填充 |
| `autoCaptureEnabled` | `true` | 是否启用登录凭据捕获 |

---

## 四、构建与部署

### 依赖安装

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

### 生产构建

```bash
npm run build        # 产物输出到 dist/
```

### 加载到 Chrome

1. 浏览器访问 `chrome://extensions/`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择项目 `dist/` 目录

### Chrome 扩展权限说明

| 权限 | 用途 |
|------|------|
| `storage` | 存储加密后的密码库和设置 |
| `activeTab` | 获取当前标签页 URL 用于自动填充 |
| `contextMenus` | 右键菜单 → 快速填充 |
| `scripting` | 动态注入 Content Script |
| `<all_urls>` | 所有网站都可以使用自动填充 |

---

## 五、开发难点与解决方案

| 难点 | 解决方案 |
|------|---------|
| **表单检测多样性** | 多选择器策略（30+ 选择器），智能分类登录/注册表单 |
| **加密安全** | 使用浏览器原生 Web Crypto API，AES-256-GCM AEAD，PBKDF2 60万次迭代 |
| **iframe 处理** | `content_scripts.all_frames: true` 支持所有 frame |
| **Manifest V3 Service Worker** | 无状态设计，每次消息处理后立即响应，通过 storage 持久化状态 |
| **跨域安全** | 通过 `chrome.runtime.sendMessage` 桥接通信，Content Script 使用 `setNativeValue` 绕过 React 受控组件 |

---

## 六、开发路径（已完成）

1. ✅ 搭建 Chrome 扩展基本骨架（manifest + popup + content script）
2. ✅ 实现加密/解密模块
3. ✅ 实现密码库的 CRUD
4. ✅ 实现表单检测 + 自动填充
5. ✅ 完善 UI 和用户体验
6. ⬜ 迭代加上进阶功能（云同步/2FA/暗黑模式等）
