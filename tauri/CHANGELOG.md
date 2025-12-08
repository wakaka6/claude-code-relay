# Changelog

本项目的所有重要更改都将记录在此文件中。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Added

- 使用统计功能
  - 新增 UsageStats 页面，可视化展示 token 使用量统计
  - 按客户端 API Key、账户、模型维度展示使用数据
  - 支持按时间范围筛选统计数据
  - 与后端 SQLite 数据库集成，实时读取使用记录
- 批量账户管理功能
  - 新增 `BatchImportDialog` 批量导入账户对话框
  - 支持批量导入 Claude API Key、Claude OAuth、Gemini、OpenAI Responses 账户
  - 自动验证导入数据，检测重复和无效项
  - 批量应用高级选项（自定义 API URL、代理配置）
  - 显示导入结果统计（成功、重复、失败）
- UI 组件库扩展
  - 新增 `dialog` 组件（基于 Radix UI）
  - 新增 `label` 组件
  - 新增 `select` 下拉选择组件
  - 新增 `textarea` 文本域组件
  - 所有组件支持暗色主题和无障碍访问
- 构建脚本
  - 新增 `scripts/prepare-build.ps1` Windows 构建准备脚本
  - 新增 `scripts/prepare-build.sh` Linux/macOS 构建准备脚本
  - 自动构建 cc-relay-server 并复制到 binaries 目录
  - 支持多平台目标文件自动识别
- 国际化更新
  - 账户页面批量导入相关文本（中英文）
  - 使用统计页面文本（中英文）
  - 错误提示和成功消息（中英文）

### Changed

- 优化账户管理页面
  - 新增批量导入入口按钮
  - 改进账户列表布局和交互
  - 更新操作按钮样式和图标
- 构建流程优化
  - package.json 新增 `tauri:build` 脚本，自动调用准备脚本
  - 简化打包流程，一键完成服务器构建和应用打包

### Fixed

- Windows 平台体验优化
  - 修复启动服务器时显示黑色控制台窗口的问题
  - 使用 Windows 子系统标志隐藏控制台，提供原生应用体验

## [0.1.0] - 2025-12-06

### Added

- 初始 Tauri 桌面应用版本
- 核心功能
  - 服务器管理：一键启动/停止 cc-relay-server
  - 配置管理：可视化编辑 config.toml 配置文件
  - 账户管理：增删改查多个 AI 账户
  - 实时日志：彩色日志输出，支持自动滚动
  - 设置面板：服务器、会话、应用相关配置
- 技术栈
  - Tauri 1.6：跨平台桌面应用框架
  - React 18：前端 UI 框架
  - TypeScript 5：类型安全开发
  - TailwindCSS + shadcn/ui：现代化 UI 设计
  - i18next：国际化支持（中英文）
- 平台支持
  - Windows (x64)
  - macOS (x64/arm64)
  - Linux (x64/arm64)
- 特性
  - 系统托盘：最小化到托盘，快捷菜单
  - 开机自启：可选的开机自动启动功能
  - 端口检测：自动检测端口占用并提示处理
  - 嵌入式服务器：打包 cc-relay-server 二进制文件到应用中
  - 主题支持：深色/浅色主题切换
  - 响应式设计：适配不同窗口尺寸
- 页面组件
  - Dashboard：服务器状态控制和实时日志
  - Accounts：账户管理（支持 Claude、Gemini、OpenAI Responses）
  - Settings：服务器配置、会话配置、应用设置
  - Logs：历史日志查看
