'use strict';

// Renders src/renderer/assets/logo.svg (or the file given as an argument) to
// build/icon.png at 512x512, the app icon used by the window and installers.
// usage: npm run icon [-- path/to/logo.svg|png]

const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow } = require('electron');

const SIZE = 512;
const root = path.join(__dirname, '..');
const arg = process.argv.slice(2).find((a) => !a.startsWith('-') && a !== '.' && !a.endsWith('make-icon.js'));
const source = path.resolve(arg || path.join(root, 'src', 'renderer', 'assets', 'logo.svg'));
const target = path.join(root, 'build', 'icon.png');

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    useContentSize: true,
    webPreferences: { offscreen: true },
  });
  // embedded as a data URI: a data: page cannot load file:// images
  const types = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
  const type = types[path.extname(source).toLowerCase()];
  if (!type) throw new Error(`unsupported logo type: ${source}`);
  const url = `data:${type};base64,${fs.readFileSync(source).toString('base64')}`;
  const html = `<html><body style="margin:0;background:transparent">
    <img src="${url}" style="width:${SIZE}px;height:${SIZE}px;object-fit:contain;display:block"></body></html>`;
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, image.resize({ width: SIZE, height: SIZE }).toPNG());
  console.log(`wrote ${path.relative(root, target)} from ${path.relative(root, source)}`);
  app.quit();
});
