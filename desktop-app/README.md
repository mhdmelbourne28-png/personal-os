# Aurelia OS — Native Desktop PC App (Windows / macOS / Linux)

Run **Aurelia OS** directly on your desktop without opening browser tabs:

- **Obsidian & Champagne Gold Native Window** (`#0A0A0C`) with persistent sign-in session (`persist:aurelia-os`).
- **System Tray Resident** — closing the window minimizes quietly to your tray so 10–15 min 3-account auto-sync stays alive.
- **Global Quick-Summon Hotkey** — press **`Ctrl + Shift + Space`** (Windows/Linux) or **`Cmd + Shift + Space`** (macOS) from anywhere to show/hide your dashboard instantly.
- **Launch on Startup** — right-click the tray icon and check **Launch on PC Startup**.

## Quick Launch (from source)
```bash
cd desktop-app
npm install
npm start
```

## Build a Permanent Installer (`.exe` / `.dmg` / `.AppImage`)
```bash
# Windows installer (.exe)
npm run dist:win

# macOS disk image (.dmg)
npm run dist:mac

# Linux AppImage
npm run dist:linux
```

## 10-Second No-Build Windows Shortcut
You can also download `Install-Aurelia-OS-Windows.bat` directly from inside Aurelia OS (`Download App → Desktop PC App`) to create standalone Desktop and Start Menu shortcuts immediately.
