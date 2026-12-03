// =====================================================
//  PRTPL — Electron main process
//  Opens the app window and checks GitHub Releases for updates.
// =====================================================
const path = require('path');
const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron');
const db = require('./db');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (e) { /* updater unavailable in dev */ }

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'PRTPL',
    backgroundColor: '#0a0a0f',
    show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Never let the app navigate away or open pages inside itself.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [{ role: 'quit', label: 'Exit' }]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check for updates',
          click: () => checkForUpdates(true)
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupUpdater() {
  if (!autoUpdater || !app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', info => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      title: 'Update ready',
      message: `PRTPL ${info.version} is ready to install.`,
      detail: 'Restart the application to finish the update.'
    }).then(({ response }) => {
      if (response === 0) autoUpdater.quitAndInstall();
    });
  });
  autoUpdater.on('error', err => console.error('Update error:', err && err.message));

  checkForUpdates(false);
  setInterval(() => checkForUpdates(false), 4 * 60 * 60 * 1000);
}

function checkForUpdates(userInitiated) {
  if (!autoUpdater || !app.isPackaged) {
    if (userInitiated) dialog.showMessageBox(mainWindow, { message: 'Updates are available in the installed version only.' });
    return;
  }
  autoUpdater.checkForUpdates().then(result => {
    if (userInitiated && (!result || !result.updateInfo || result.updateInfo.version === app.getVersion())) {
      dialog.showMessageBox(mainWindow, { message: `You are on the latest version (${app.getVersion()}).` });
    }
  }).catch(err => {
    if (userInitiated) dialog.showMessageBox(mainWindow, { type: 'error', message: 'Could not check for updates.', detail: err.message });
  });
}

// ----- Database bridge: the page asks, this process talks to PostgreSQL -----
function isAppPage(event) {
  try { return new URL(event.senderFrame.url).protocol === 'file:'; } catch (e) { return false; }
}

function friendlyDbError(err) {
  const code = err && err.code;
  if (code === 'ECONNREFUSED') return 'Cannot reach the database. Check that PostgreSQL is running and that prtpl-db.json has the right host and port.';
  if (code === '28P01') return 'Database login failed. Check the user and password in prtpl-db.json.';
  if (code === '3D000') return 'The prtpl database does not exist. Run database/01-create-database.sql first.';
  if (code === '42P01') return 'A database table is missing. Run database/02-create-tables.sql first.';
  if (code === 'ENOTFOUND') return 'The database host name cannot be found. Check host in prtpl-db.json.';
  return (err && err.message) || 'Unknown database error.';
}

function handleDb(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isAppPage(event)) return { ok: false, error: 'Not allowed.' };
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      console.error('[db]', channel, err);
      return { ok: false, error: friendlyDbError(err) };
    }
  });
}

function registerDbHandlers() {
  handleDb('db:loadAll', () => db.loadAll());
  handleDb('db:test', () => db.testConnection());
  handleDb('db:addVehicle', values => db.addVehicle(values));
  handleDb('db:updateVehicle', (id, values) => db.updateVehicle(id, values));
  handleDb('db:deleteVehicle', id => db.deleteVehicle(id));
  handleDb('db:addColumn', (label, type) => db.addColumn(label, type));
  handleDb('db:importVehicles', payload => db.importVehicles(payload));
  handleDb('db:clearLog', () => db.clearLog());
}

// Single instance: a second launch focuses the existing window.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    buildMenu();
    registerDbHandlers();
    createWindow();
    setupUpdater();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('before-quit', () => { db.close().catch(() => {}); });
}
