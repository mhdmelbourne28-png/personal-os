const { app, BrowserWindow, Menu, Tray, globalShortcut, nativeImage, shell } = require('electron');
const path = require('path');

const APP_URL = process.env.PERSONAL_OS_URL || 'https://my-personal-os.cloud.run';
const SUMMON_HOTKEY = 'CommandOrControl+Shift+Space';

let mainWindow = null;
let tray = null;
let isQuitting = false;

function createObsidianIcon() {
  // 16x16 Obsidian Gold SVG encoded as data URL for crisp cross-platform tray icon
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="16" fill="#0A0A0C"/>
    <rect x="6" y="6" width="52" height="52" rx="12" fill="none" stroke="#D8A84E" stroke-width="3"/>
    <circle cx="32" cy="32" r="10" fill="#D8A84E"/>
  </svg>`;
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  );
}

function isAllowedInAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return (
      u.origin === new URL(APP_URL).origin ||
      u.hostname.endsWith('accounts.google.com') ||
      u.hostname.endsWith('firebaseapp.com') ||
      u.hostname.endsWith('googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    title: 'Personal OS — Command Center',
    backgroundColor: '#0A0A0C',
    autoHideMenuBar: true,
    icon: createObsidianIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      partition: 'persist:personal-os',
    },
  });

  mainWindow.loadURL(APP_URL);

  // Keep Google OAuth & Firebase sign-in popups working cleanly inside Electron,
  // while opening external Gmail/Drive/YouTube links in the OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedInAppUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          backgroundColor: '#0A0A0C',
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            partition: 'persist:personal-os',
          },
        },
      };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function createTray() {
  tray = new Tray(createObsidianIcon().resize({ width: 16, height: 16 }));
  tray.setToolTip('Personal OS — Always-On Command Center (Ctrl+Shift+Space)');

  const loginSettings = app.getLoginItemSettings();
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open Personal OS',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Open Cinema Atelier',
      click: () => {
        if (mainWindow) {
          mainWindow.loadURL(`${APP_URL}/?tab=studio`);
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Open Daily To-Do & Tasks',
      click: () => {
        if (mainWindow) {
          mainWindow.loadURL(`${APP_URL}/?tab=reminders`);
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Launch on PC Startup',
      type: 'checkbox',
      checked: Boolean(loginSettings.openAtLogin),
      click: (item) => {
        app.setLoginItemSettings({ openAtLogin: item.checked });
      },
    },
    {
      label: 'Reload Dashboard',
      click: () => mainWindow?.reload(),
    },
    { type: 'separator' },
    {
      label: 'Quit Personal OS',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', toggleWindow);
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createMainWindow();
    createTray();
    globalShortcut.register(SUMMON_HOTKEY, toggleWindow);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      } else {
        mainWindow?.show();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });
}
