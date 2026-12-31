<p align="center">
  <b>简体中文</b> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <img src="docs/screenshots/hero.png" alt="BiliMux：把收藏与缓存，变成随时可播放的 MP4" width="900" />
</p>

<p align="center">
  <a href="https://github.com/W-David/bilimux/releases/latest">
    <img src="https://img.shields.io/github/v/release/W-David/bilimux?style=flat-square" alt="Latest release" />
  </a>
  <a href="https://github.com/W-David/bilimux/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/W-David/bilimux?style=flat-square" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-2f2f33?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/stack-Electron%2045%20%C2%B7%20Vue%203%20%C2%B7%20TypeScript-2f2f33?style=flat-square" alt="Electron 45 · Vue 3 · TypeScript" />
</p>

<!-- latest-downloads:start -->
<p align="center">
  <a href="https://github.com/W-David/bilimux/releases/latest/download/BiliMux-v2.3.0-setup.exe">
    <img src="https://img.shields.io/badge/Windows-x64-2f2f33?style=for-the-badge&logo=windows&logoColor=white" alt="Windows x64 下载" />
  </a>
  <a href="https://github.com/W-David/bilimux/releases/latest/download/BiliMux-v2.3.0.dmg">
    <img src="https://img.shields.io/badge/macOS-Apple%20Silicon-2f2f33?style=for-the-badge&logo=apple&logoColor=white" alt="macOS Apple Silicon 下载" />
  </a>
  <a href="https://github.com/W-David/bilimux/releases/latest/download/BiliMux-v2.3.0.AppImage">
    <img src="https://img.shields.io/badge/Linux-AppImage-2f2f33?style=for-the-badge&logo=linux&logoColor=white" alt="Linux AppImage 下载" />
  </a>
  <a href="https://github.com/W-David/bilimux/releases/latest/download/bilimux_2.3.0_amd64.deb">
    <img src="https://img.shields.io/badge/Linux-deb-2f2f33?style=for-the-badge&logo=debian&logoColor=white" alt="Linux deb 下载" />
  </a>
</p>
<!-- latest-downloads:end -->

<p align="center">
  <a href="#我做这个软件的初衷">初衷</a> ·
  <a href="#界面预览">界面预览</a> ·
  <a href="#使用流程">使用流程</a> ·
  <a href="#安装">安装</a> ·
  <a href="#开发">开发</a> ·
  <a href="#技术栈">技术栈</a> ·
  <a href="#数据与隐私">数据与隐私</a>
</p>

---

## 这是什么

BiliMux 是一个基于 Electron 的跨平台桌面应用，支持 Windows、macOS 与 Linux。它把 B 站的收藏、追番、追剧和客户端缓存放进同一个工作台：登录后批量下载并合成 MP4，也可以扫描本机缓存一键转换。

## 我做这个软件的初衷

- **视频转换**：B 站官方客户端下载的视频只能用官方客户端播放，所以我的初衷是把下载下来的视频转成 MP4 格式，既方便自己截图，也方便剪辑。
- **登录下载**：视频下载做成了登录后下载的形式。不登录时，可获取的视频流清晰度受限，下载速度也会受到影响。

## 界面预览

<p align="center">
  <img src="docs/screenshots/library-favorites.png" alt="片库 · 收藏：收藏夹封面卡片、视频预览与分集列表" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/library-bangumi.png" alt="片库 · 追番：海报墙、预览简介与分集列表" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/library-cinema.png" alt="片库 · 追剧：电影海报墙、上映时间与观看进度" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/library-cache.png" alt="本机缓存：按全部 / 已完成 / 待转换筛选，支持播放与转换" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/tasks.png" alt="任务：下载与转换任务列表，支持筛选、暂停、继续与清空历史" width="900" />
</p>

<p align="center">
  <img src="docs/screenshots/settings.png" alt="设置：其他选项与关于页" width="900" />
</p>

## 使用流程

**下载**：扫码登录 → 片库选择收藏 / 追番 / 追剧 → 选分集与清晰度 → 下载所选，进度在「任务」页查看。

**转换**：在「设置 → 视频转换」确认缓存目录 → 打开「片库 → 本机缓存」→ 缓存扫描 → 点击转换。

## 安装

点击顶部按钮可直接下载最新版本，或到 [Releases](https://github.com/W-David/bilimux/releases) 选择其他版本：

| 平台    | 架构          | 安装包                |
| ------- | ------------- | --------------------- |
| Windows | x64           | NSIS 安装包（`.exe`） |
| macOS   | Apple Silicon | DMG（`.dmg`）         |
| Linux   | x64           | AppImage 与 deb       |

Windows / Linux 可在应用内检查更新；macOS 未签名，需手动下载安装。首次打开若提示「已损坏」，执行：

```bash
sudo xattr -rd com.apple.quarantine /Applications/BiliMux.app
```

## 开发

需要 Node.js >= 22 与 pnpm >= 12。

```bash
pnpm install
pnpm dev          # 热更新，渲染进程 :8880
pnpm lint
pnpm typecheck
pnpm test
pnpm build        # 类型检查并构建到 out/
pnpm build:mac    # 或 build:win / build:linux → dist/
```

开发模式使用独立的 `bilimux-dev` 目录；推送 `v*` tag 会触发 GitHub Actions 构建三平台安装包并生成 draft Release。

## 技术栈

| 领域         | 技术                                                                |
| ------------ | ------------------------------------------------------------------- |
| 桌面框架     | Electron 45、electron-vite 6、electron-builder 26、electron-updater |
| 渲染层       | Vue 3、Vue Router、Pinia、Tailwind CSS v4、Reka UI、Lucide Icons    |
| 语言与构建   | TypeScript、Vite 8                                                  |
| 主进程与存储 | got、tough-cookie、electron-store、SQLite                           |
| 媒体处理     | GPAC MP4Box（内置）、Bilibili DASH 音视频分轨下载                   |
| 测试与规范   | ESLint 10、Prettier 3、Vitest 5                                     |

## 目录结构

| 路径                          | 说明                                               |
| ----------------------------- | -------------------------------------------------- |
| `src/main/`                   | 主进程：应用生命周期、窗口、下载与转换、存储与更新 |
| `src/main/ipc/`               | 主进程 IPC 处理器                                  |
| `src/preload/`                | contextBridge 预加载脚本                           |
| `src/renderer/`               | Vue 3 渲染进程（页面、组件、Store 与样式）         |
| `src/shared/`                 | 跨进程类型、IPC 协议与共享纯函数                   |
| `extra/{darwin,linux,win32}/` | 各平台内置 MP4Box                                  |
| `tests/`                      | Vitest 单元测试                                    |
| `build/`、`resources/`        | 应用图标与打包资源                                 |
| `out/`、`dist/`               | 构建产物与安装包（已忽略）                         |

## 数据与隐私

- 配置、登录态、任务记录与缓存保存在 `app.getPath('userData')`。
- 媒体默认存储在 `<系统视频目录>/bilibili`，输出到 `output/convert` 与 `output/download`，可在设置中修改。
- 正式版数据目录为 `bilimux`，开发模式为 `bilimux-dev`；重置设置不会退出登录或删除已下载文件。

## 反馈

发现问题或有功能建议，欢迎到 [Issues](https://github.com/W-David/bilimux/issues) 反馈。

## About

**rushwang** · [@W-David](https://github.com/W-David) · <cooody@163.com>

## License

本项目基于 [MIT License](LICENSE) 开源。内置 MP4Box 来自 [GPAC](https://gpac.io/)，遵循 LGPL v2.1 或更新版本，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## Notice

本项目与哔哩哔哩无关，仅供个人学习使用。请遵守 B 站用户协议，勿用于传播或商业用途。
