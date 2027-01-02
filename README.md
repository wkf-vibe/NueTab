# NueTab - 极简且强大的新标签页扩展

![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)
![Firefox](https://img.shields.io/badge/Firefox-supported-orange.svg)
![Chrome](https://img.shields.io/badge/Chrome-supported-brightgreen.svg)

**NueTab** 是一款专注于美观、性能与高度可定制化的新标签页扩展，同时深度适配 **Firefox** 与 **Chrome**。它摒弃了繁杂的信息流，还原标签页最纯粹的导航功能，同时提供强大的个性化配置。

![NueTab Screenshot](./sc.png)

> 此项目绝大部分内容由 AI 生成，本人仅做 bug 处理与部分功能添加修改。
>
> Co-Authored-By: [Claude](https://claude.ai) (Anthropic)

## 核心特性

- **高度可定制主题与预设** — 内置 5 套一键主题预设，支持纯色、渐变、必应每日壁纸、本地图片与视频背景（IndexedDB 存储，无 5MB 限制）及毛玻璃特效
- **自由拖拽布局** — 主页图标支持拖拽排序、跨分类移动与顶部回收站快速删除（完整适配 Firefox & Chrome 拖拽事件）
- **智能搜索与快捷键盘** — 内置百度、Google、Bing 引擎与实时搜索建议；支持按 `/` 快速聚焦搜索框、`Esc` 逐层关闭浮层
- **应用抽屉** — 底部上滑或点击展开应用库，支持分类管理
- **侧边栏助手** — 右侧滑出侧边栏，快速访问历史记录与书签树（兼容 Firefox 与 Chrome 书签根节点）
- **实时天气** — 基于 Open-Meteo 的精准天气显示，支持城市搜索
- **数据管理** — 以 `storage.local` 为单一数据源，支持跨标签页实时同步与 JSON 导入/导出
- **隐私优先** — 所有数据仅存储在本地，不收集任何用户信息

## 安装

### Firefox（推荐）

1. 前往 [AMO 页面](https://addons.mozilla.org/addon/nuetab) 安装，或下载 [Releases](https://github.com/wkf-vibe/NueTab/releases) 中的 ZIP 包解压
2. 如从源码构建：
   ```bash
   git clone https://github.com/wkf-vibe/NueTab.git
   cd NueTab
   npm install
   npm run build
   ```
3. 打开 Firefox 访问 `about:debugging#/runtime/this-firefox`，点击「临时载入附加组件」，选择 `dist/manifest.json`

### Chrome

1. 从 [Releases](https://github.com/wkf-vibe/NueTab/releases) 下载 ZIP 解压，或按上方步骤执行 `npm run build` 生成 `dist/`
2. 地址栏输入 `chrome://extensions/`，开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择 `dist` 文件夹

## 开发与校验

```bash
npm install        # 安装 TypeScript 与 esbuild
npm run typecheck  # TypeScript 严格类型检查
npm run test       # 运行单元测试
npm run build      # 构建扩展产物到 dist/
npm run verify     # 一键运行类型检查 + 单测 + 构建 + 版本一致性校验
```

## 配置说明

点击页面右下角的 **⚙ 设置** 按钮进入配置面板：

- **常规** — 链接打开方式、天气城市、分类管理
- **布局** — 背景类型与壁纸上传（IndexedDB 存储）、图标间距、网格列数
- **样式** — 一键主题预设、深色/浅色/毛玻璃模式、自定义字体颜色
- **引擎** — 搜索建议开关、自定义搜索引擎
- **数据** — 导入/导出配置、本地媒体缓存清理、完全重置

## 更新日志

### v2.0.0

- 全面重构为 TypeScript + esbuild 模块化架构，新增单元测试与 GitHub Actions CI
- 深度适配 Firefox（通用书签树根节点、过滤书签分隔符、拖拽 `dataTransfer` 兼容、标准滚动条与 `background-clip`、零内联事件 CSP 合规、`about:` 过滤）
- 统一以 `storage.local` 为单一数据源，自动平滑迁移旧版 `localStorage` 数据；本地上传壁纸/视频/图标接入 IndexedDB（`idb://`）存储
- 智能搜索升级：支持 `Tab` 键循环切引擎、`g `/`b `/`bd ` 前缀临时切引擎、网址/域名直达及 `/` 键帽提示
- 天气组件新增 30 分钟本地缓存，打开新标签页秒显温度不闪烁
- 新增 5 套一键主题预设、全局强调色选择器、滑块实时数值、简洁模式（隐藏图标文字）、弹窗入场动效与毛玻璃 Toast/确认弹窗
- 新增应用库与侧边栏（书签/历史）实时搜索、快捷方式编辑弹窗删除与回车保存、Popup 页面预览与分类直选

### v1.2.1

- 全面加固 XSS 防护（DOM API 挂载、SVG 白名单清洗、`escapeHtml` 引号转义）
- 优化时钟更新频率与数据校验导入流程

### v1.2.0

- 新增 Firefox 浏览器支持（Manifest V3 双浏览器兼容）
- 新增导入配置功能与搜索候选词键盘上下选择
- 修复颜色选择器、层级遮挡、图标上传与背景 URL 注入等问题

### v1.0.0

- 初始发布，支持基础导航、搜索建议与拖拽删除交互

## 贡献与反馈

欢迎提交 Issue 反馈 Bug 或建议新功能。如果你喜欢这个项目，请点亮 Star！

## 许可证

[MIT License](./LICENSE)
