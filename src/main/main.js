'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const { Store } = require('../core/store');
const { LogWatcher } = require('../core/watcher');
const { nextColor } = require('../core/palette');
const { defaultProjectName } = require('../core/projects');
const { existingSopFiles, exportSop } = require('../core/sop');

const ICON = path.join(__dirname, '..', '..', 'build', 'icon.png');
const BACKGROUND = '#121113';

let store;
let watcher;
let win;

function notifyChanged() {
  if (win && !win.isDestroyed()) win.webContents.send('timemark:changed');
}

function projectsWithStatus() {
  return store.listProjects().map((project) => ({
    ...project,
    logPath: LogWatcher.logPath(project),
    status: watcher.status.get(project.id) || { state: 'watching', message: '' },
  }));
}

async function addProject() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose the folder that holds time.log',
    properties: ['openDirectory'],
  });
  if (canceled || !filePaths.length) return null;
  const folder = filePaths[0];
  if (store.listProjects().some((p) => p.folder === folder)) {
    return { error: 'That folder is already a project.' };
  }
  if (!fs.existsSync(path.join(folder, 'time.log'))) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: ['Add anyway', 'Cancel'],
      defaultId: 0,
      cancelId: 1,
      message: 'No time.log in this folder yet',
      detail: 'Timemark will pick up entries as soon as the time-marking SOP writes the log here.',
    });
    if (response !== 0) return null;
  }
  const color = nextColor(store.listProjects().map((p) => p.color));
  const project = store.addProject({ name: defaultProjectName(folder), color, folder });
  watcher.watch(project);
  return project;
}

async function removeProject(id) {
  const project = store.getProject(id);
  if (!project) return false;
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Remove', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    message: `Remove ${project.name}?`,
    detail: `Its ${project.entries} stored entries are deleted from Timemark. The log file itself is not touched.`,
  });
  if (response !== 0) return false;
  watcher.unwatch(id);
  store.removeProject(id);
  return true;
}

async function downloadSop() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose where to save the time-marking SOP',
    buttonLabel: 'Save here',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths.length) return null;
  const target = filePaths[0];
  const existing = existingSopFiles(target);
  if (existing.length) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Replace', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message: 'Replace the existing SOP files?',
      detail: `${existing.join(' and ')} already exist in this folder.`,
    });
    if (response !== 0) return null;
  }
  const files = exportSop(target);
  shell.showItemInFolder(files[0]);
  return { folder: target };
}

function registerIpc() {
  ipcMain.handle('projects:list', () => projectsWithStatus());
  ipcMain.handle('projects:add', () => addProject());
  ipcMain.handle('projects:update', (_event, id, changes) => store.updateProject(id, changes));
  ipcMain.handle('projects:remove', (_event, id) => removeProject(id));
  ipcMain.handle('projects:reveal', (_event, id) => {
    const project = store.getProject(id);
    if (project) shell.openPath(project.folder);
  });
  ipcMain.handle('sessions:between', (_event, from, to) => store.sessionsBetween(from, to));
  ipcMain.handle('sop:download', () => downloadSop());
}

function createWindow() {
  const mac = process.platform === 'darwin';
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 600,
    title: 'Timemark',
    icon: ICON,
    backgroundColor: BACKGROUND,
    show: false,
    titleBarStyle: mac ? 'hiddenInset' : 'hidden',
    titleBarOverlay: mac ? undefined : { color: BACKGROUND, symbolColor: '#a19ca6', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.once('ready-to-show', () => win.show());
  // the window only ever shows the app: a dropped file or a stray link would
  // otherwise navigate away from it
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  // links open in the system browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    store = new Store(path.join(app.getPath('userData'), 'timemark.db'));
    watcher = new LogWatcher(store);
    watcher.on('change', notifyChanged);
    watcher.on('status', notifyChanged);
    registerIpc();
    watcher.start();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('will-quit', () => {
    if (watcher) watcher.stop();
    if (store) store.close();
  });
}
