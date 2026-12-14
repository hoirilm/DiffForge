const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const SKIP_DIRS = new Set(['.git', 'node_modules', '.DS_Store', 'dist', '.next', '.nuxt']);
const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif',
  'pdf', 'zip', 'tar', 'gz', 'tgz', '7z', 'rar',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'mp3', 'wav', 'ogg', 'mp4', 'mov', 'avi', 'mkv', 'webm',
  'exe', 'dll', 'so', 'dylib', 'dmg', 'pkg', 'bin', 'wasm', 'sqlite', 'db',
]);

function isBinaryBuffer(buf, relPath) {
  const dot = relPath.lastIndexOf('.');
  if (dot >= 0 && BINARY_EXTENSIONS.has(relPath.slice(dot + 1).toLowerCase())) {
    return true;
  }
  const len = Math.min(buf.length, 8192);
  for (let i = 0; i < len; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

async function scanDirectoryRecursive(rootDir) {
  const files = [];

  async function walk(currentDir, prefix) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        await walk(fullPath, relPath);
      } else if (entry.isFile()) {
        try {
          const stat = await fs.stat(fullPath);
          const buf = await fs.readFile(fullPath);
          const isBinary = isBinaryBuffer(buf, relPath);
          files.push({
            path: relPath,
            isBinary,
            text: isBinary ? undefined : buf.toString('utf8'),
            base64: isBinary ? buf.toString('base64') : undefined,
            size: stat.size,
            lastModified: stat.mtimeMs,
          });
        } catch {
          // Ignore unreadable system files
        }
      }
    }
  }

  await walk(rootDir, '');
  return files;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 920,
    minHeight: 600,
    title: 'DiffForge — Folder Diff & Merge',
    backgroundColor: '#0e0e10',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

ipcMain.handle('fs:pickDirectory', async (_event, title) => {
  const result = await dialog.showOpenDialog({
    title: title || 'Pilih Folder',
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  const rootPath = result.filePaths[0];
  const files = await scanDirectoryRecursive(rootPath);
  return {
    name: path.basename(rootPath),
    rootPath,
    files,
  };
});

ipcMain.handle('fs:pickFile', async (_event, title) => {
  const result = await dialog.showOpenDialog({
    title: title || 'Pilih File',
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  const filePath = result.filePaths[0];
  const name = path.basename(filePath);
  const stat = await fs.stat(filePath);
  const buf = await fs.readFile(filePath);
  const isBinary = isBinaryBuffer(buf, name);
  return {
    name,
    filePath,
    isBinary,
    text: isBinary ? undefined : buf.toString('utf8'),
    base64: isBinary ? buf.toString('base64') : undefined,
    size: stat.size,
    lastModified: stat.mtimeMs,
  };
});

ipcMain.handle('fs:writeSingleFile', async (_event, filePath, payload) => {
  const resolved = path.resolve(filePath);
  if (payload.isBinary && payload.base64) {
    await fs.writeFile(resolved, Buffer.from(payload.base64, 'base64'));
  } else {
    await fs.writeFile(resolved, payload.text ?? '', 'utf8');
  }
  return { written: 1 };
});

ipcMain.handle('fs:applyOperations', async (_event, rootPath, operations) => {
  const resolvedRoot = path.resolve(rootPath);
  let written = 0;
  let deleted = 0;

  for (const op of operations) {
    const targetPath = path.resolve(resolvedRoot, op.path);
    // Prevent path traversal outside selected folder
    if (!targetPath.startsWith(resolvedRoot + path.sep)) {
      throw new Error(`Invalid relative path outside root folder: ${op.path}`);
    }

    if (op.action === 'delete') {
      await fs.rm(targetPath, { force: true });
      deleted += 1;
    } else {
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      if (op.isBinary && op.base64) {
        await fs.writeFile(targetPath, Buffer.from(op.base64, 'base64'));
      } else {
        await fs.writeFile(targetPath, op.text ?? '', 'utf8');
      }
      written += 1;
    }
  }

  return { written, deleted };
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
