# 个人控制台

Windows 本地桌面应用，基于 Electron + React + Tailwind CSS 构建。

## 功能模块

- **文件助手** — 文件夹树浏览 + AI 对话执行文件操作
- **凭据保险箱** — AES-256 加密存储账号密码
- **快速笔记** — 标签化笔记，支持搜索
- **我的设备** — 设备登记与 Supabase 云端同步

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式运行
npm run dev

# 构建前端
npm run build

# 生产模式运行
npm start
```

## 配置

### Claude API（文件助手 AI）

编辑 `config/claude.js`，填入 API Key：

```js
export default {
  apiKey: 'your-api-key-here',
  model: 'claude-sonnet-4-6',
};
```

### Supabase（云端同步）

编辑 `config/supabase.js`，填入项目 URL 和 anon key：

```js
export default {
  url: 'https://your-project.supabase.co',
  anonKey: 'your-anon-key',
};
```

## 数据存储

所有数据文件存储在项目 `/data` 目录：

| 文件 | 说明 |
|------|------|
| `vault.enc` | 加密凭据数据 |
| `notes.json` | 笔记数据 |
| `device.json` | 本机设备信息 |

换电脑时只需复制整个项目文件夹，运行 `npm install` 后即可使用。

## 技术栈

- Electron 33
- React 18
- Vite 6
- Tailwind CSS 3
- crypto-js (AES-256)
- @supabase/supabase-js
