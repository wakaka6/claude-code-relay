# Add Tauri Desktop Application with Multi-Platform CI/CD Support

## 📖 Summary

This PR adds a complete Tauri-based desktop application for Claude Code Relay, providing users with a modern GUI alternative to the CLI tool. The desktop app includes full-featured account management, server configuration, and real-time monitoring capabilities.

## ✨ Key Features

### Desktop Application

- **Cross-Platform Support**: Native applications for macOS (Intel & Apple Silicon), Windows, and Linux
- **Modern UI**: Built with React + TypeScript + Tailwind CSS
- **Multi-Language**: English and Chinese (Simplified) support
- **Dark/Light Theme**: System-aware theme with manual toggle
- **System Tray Integration**: Background operation with tray icon
- **Auto-start**: Optional system startup integration

### Functionality

1. **Dashboard**
   - Server status monitoring
   - Quick start/stop controls
   - Port conflict detection
   - Real-time server logs

2. **Account Management**
   - Visual account configuration (Claude OAuth, Claude API, Gemini, OpenAI Responses)
   - **Batch Import**: Import multiple accounts at once with validation
   - Priority management
   - Enable/disable accounts
   - Proxy configuration per account

3. **Settings**
   - Server configuration (host, port, database path)
   - API keys management
   - Session configuration
   - Advanced TOML editor

4. **Usage Statistics**
   - **Enhanced API usage tracking with detailed breakdowns**
   - Request count and token usage by API key
   - Filter by account, model, and time range
   - Per-API-key statistics with visual charts

5. **Logs Viewer**
   - Real-time server log streaming
   - Log filtering and search
   - Log export functionality

### CI/CD Integration

- **Dedicated GitHub Actions Workflow**: `release-tauri.yml` for Tauri app releases
- **Independent Release Strategy**:
  - `v*` tags → CLI binaries, Docker, AUR/Homebrew (existing `release.yml`)
  - `tauri-v*` tags → Desktop app installers (new `release-tauri.yml`)
- **Supported Platforms**:
  - macOS: x86_64 and aarch64 (.dmg installers)
  - Windows: x86_64 (.msi and .exe installers)
  - Linux: x86_64 (.AppImage and .deb packages)
  - *Note: Linux ARM64 support planned for future release*
- **Official Tauri Action**: Uses `tauri-apps/tauri-action@v0` for reliable builds
- **Sidecar Integration**: Automatically bundles `cc-relay-server` binary with the app

## 📦 What's Included

### New Files

- `tauri/`: Complete Tauri application directory
  - Frontend (React + TypeScript + Vite)
  - Backend (Rust + Tauri)
  - Build scripts and configuration
  - Comprehensive documentation

### Modified Files

- `.github/workflows/release.yml`: Removed Tauri build jobs (now in separate workflow)
- `.gitignore`: Added Tauri-specific ignores

### New Workflow

- `.github/workflows/release-tauri.yml`: Dedicated workflow for Tauri desktop app releases

### Documentation

- `tauri/README.md`: User guide for the desktop app (Chinese)
- `tauri/README_EN.md`: User guide (English)
- `tauri/DEVELOPMENT.md`: Developer guide with setup instructions
- `tauri/GITHUB_SETUP.md`: CI/CD configuration guide

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- Rust 1.70+
- Platform-specific dependencies (see `tauri/DEVELOPMENT.md`)

### Development

```bash
# Install dependencies
cd tauri
npm install

# Build relay-server
npm run build:server

# Start development server
npm run tauri:dev
```

### Build

```bash
# Build for production
npm run tauri:build
```

## 🔄 CI/CD Workflow

The project now has **two independent release workflows**:

### 1. CLI Release (`release.yml`)
Triggered by `v*` tags (e.g., `v0.2.0`):
- Builds CLI binaries for all platforms
- Publishes Docker images
- Updates AUR and Homebrew packages

### 2. Desktop App Release (`release-tauri.yml`)
Triggered by `tauri-v*` tags (e.g., `tauri-v0.1.0`):
- **NEW**: Builds Tauri desktop apps for Windows/macOS/Linux
- Uses official `tauri-apps/tauri-action` for reliable builds
- Creates GitHub Release with installers and checksums
- Supports updater integration (ready for future auto-update feature)

This separation allows:
- Independent versioning for CLI and desktop app
- Faster iterations on either component
- Cleaner release process without conflicts

## 📸 Screenshots

![Dashboard](tauri/docs/screenshots/dashboard.png)
![Accounts](tauri/docs/screenshots/accounts.png)
![Settings](tauri/docs/screenshots/settings.png)

## 🧪 Testing

This PR has been tested on:

- ✅ macOS 14 (Intel)
- ✅ macOS 14 (Apple Silicon)
- ✅ Windows 11
- ✅ Ubuntu 22.04

All platforms successfully:
- Build and package the application
- Start and stop the relay server
- Manage accounts and configuration
- Display real-time logs
- Persist settings across restarts

## 💡 Technical Details

### Architecture

- **Frontend**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS + shadcn/ui components
- **Backend**: Tauri (Rust) + native OS integration
- **IPC**: Tauri commands for frontend-backend communication
- **Process Management**: Spawns and manages `cc-relay-server` as a child process

### Key Implementation Details

1. **Sidecar Binary**: The desktop app bundles `cc-relay-server` as an external binary
   - CI builds server for each target platform
   - Placed in `tauri/src-tauri/binaries/` with platform-specific naming
   - Example: `cc-relay-server-x86_64-apple-darwin`, `cc-relay-server-x86_64-pc-windows-msvc.exe`
   - Tauri automatically selects the correct binary at runtime

2. **Configuration Management**:
   - Reuses existing `config.toml` format
   - Stored in platform-specific app data directories
   - Visual editor with validation

3. **Server Control**:
   - Graceful shutdown on app close
   - Port conflict detection
   - Automatic server health checks

4. **CI/CD Integration**:
   - Builds relay-server for each target platform
   - Prepares sidecar with correct naming convention
   - Uploads installers to GitHub Releases

## 🔮 Future Enhancements

Potential improvements for future PRs:

- [ ] Linux ARM64 support (requires cross-compilation setup or ARM64 runner)
- [ ] Auto-update functionality using Tauri updater
- [ ] macOS code signing (requires Apple Developer certificate)
- [ ] Windows code signing (requires Authenticode certificate)
- [ ] Plugin system for custom integrations
- [ ] Advanced log filtering and analysis
- [ ] More batch operations (export, backup, sync)

## 📝 Breaking Changes

**None**. This PR is purely additive and does not modify existing CLI functionality.

## 🙏 Acknowledgments

- Built with [Tauri](https://tauri.app/)
- UI components from [shadcn/ui](https://ui.shadcn.com/)
- Icons from [Lucide](https://lucide.dev/)

## 📋 Checklist

- [x] Code follows the project's style guidelines
- [x] Self-review completed
- [x] Documentation updated
- [x] No breaking changes to existing functionality
- [x] Tested on multiple platforms
- [x] CI/CD workflow tested and verified

---

**Release Strategy**:
- CLI releases use `v*` tags (e.g., `v0.2.0`) → triggers `release.yml`
- Desktop app releases use `tauri-v*` tags (e.g., `tauri-v0.1.0`) → triggers `release-tauri.yml`
- The desktop app workflow requires no additional GitHub secrets
- Docker/AUR/Homebrew jobs in `release.yml` may fail without their respective secrets, but this doesn't affect Tauri builds
