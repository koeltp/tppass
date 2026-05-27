# TPPass - 密码管理器

> 安全可靠的密码管理器 Chrome 扩展，支持自动填充、密码生成、云同步等功能。

---

## 📁 项目结构

```
tppass/                              # 项目根目录
├── tppass/                          # Chrome 扩展
│   ├── src/                         # 源代码
│   ├── dist/                        # 构建产物
│   ├── docs/                        # 文档
│   └── README.md                    # 扩展说明
├── tppass-server/                   # 云同步服务器
│   ├── index.js                     # 服务器入口
│   ├── db.js                        # 数据库操作
│   └── data/                        # SQLite 数据库
└── README.md                        # 本文件
```

---

## 🚀 快速开始

### 1. 安装 Chrome 扩展

```bash
cd tppass
npm install
npm run build
```

然后在 Chrome 中加载 `dist/` 目录（开发者模式）。

### 2. 启动同步服务器（可选）

```bash
cd tppass-server
npm install
npm start
```

服务运行在 `http://localhost:3000`。

---

## ✨ 功能特点

| 功能 | 说明 |
|------|------|
| 🔐 AES-256-GCM 加密 | 军事级加密保护 |
| 🖥️ 自动填充 | 智能检测表单并填充 |
| 🎲 密码生成器 | 一键生成强密码 |
| ☁️ 云同步 | 多设备数据同步 |
| 🔄 多账号切换 | 同一网站多个账号 |
| ⚙️ 灵活配置 | 多种安全策略可选 |

---

## 📖 文档

- [部署指南](tppass/docs/deployment.md)
- [需求文档](tppass/docs/requirements.md)

---

## 📄 许可证

MIT License