const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('personalOsDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  version: '2.0.0',
});
