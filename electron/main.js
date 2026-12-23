const { app, BrowserWindow, protocol, net, shell } = require('electron');
const path = require('path'), { pathToFileURL } = require('url');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.whenReady().then(() => {
  const root = path.join(__dirname, '..', 'www');
  protocol.handle('app', r => {
    const file = path.join(root, new URL(r.url).pathname);
    return file.startsWith(root) ? net.fetch(pathToFileURL(file).toString()) : new Response('', { status: 403 });
  });
  const w = new BrowserWindow({ width: 480, height: 820, autoHideMenuBar: true, title: 'صلة' });
  const external = url => /^(https:|tel:)/.test(url) && shell.openExternal(url);
  w.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app:')) { e.preventDefault(); external(url); } });
  w.loadURL('app://sela/index.html');
});
app.on('window-all-closed', () => app.quit());
