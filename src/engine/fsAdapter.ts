import { shouldIgnorePath } from './folderTree';
import type { FileContent, FolderSource } from '../types/diff';

const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'tiff',
  'pdf', 'zip', 'tar', 'gz', 'tgz', '7z', 'rar', 'bz2', 'xz',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'mp3', 'wav', 'ogg', 'flac', 'mp4', 'mov', 'avi', 'mkv', 'webm',
  'exe', 'dll', 'so', 'dylib', 'dmg', 'pkg', 'msi', 'app', 'bin',
  'wasm', 'class', 'jar', 'pyc', 'o', 'a', 'sqlite', 'db', 'psd', 'ai',
]);

export function hasBinaryExtension(path: string): boolean {
  const dot = path.lastIndexOf('.');
  if (dot < 0) return false;
  const ext = path.slice(dot + 1).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

export function isBinaryBytes(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.byteLength, 8192);
  for (let i = 0; i < sampleLen; i += 1) {
    if (bytes[i] === 0) return true;
  }
  return false;
}

const textDecoder = new TextDecoder('utf-8', { fatal: false });

export async function fileToFileContent(file: File, relPath: string): Promise<FileContent> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const binary = hasBinaryExtension(relPath) || isBinaryBytes(bytes);

  if (binary) {
    return {
      isBinary: true,
      bytes,
      size: bytes.byteLength,
      lastModified: file.lastModified,
    };
  }

  return {
    isBinary: false,
    text: textDecoder.decode(bytes),
    size: bytes.byteLength,
    lastModified: file.lastModified,
  };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export function isSingleFilePickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';
}

export function isElectronEnvironment(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronFS?.isElectron);
}

/**
 * Pick a local folder via Electron native dialog.
 */
export async function pickFolderElectron(title?: string): Promise<FolderSource | null> {
  if (!window.electronFS) return null;
  const res = await window.electronFS.pickDirectory(title);
  if (!res) return null;

  const files = new Map<string, FileContent>();
  for (const item of res.files) {
    files.set(item.path, {
      isBinary: item.isBinary,
      text: item.text,
      bytes: item.base64 ? base64ToUint8Array(item.base64) : undefined,
      size: item.size,
      lastModified: item.lastModified,
    });
  }

  return {
    name: res.name,
    kind: 'folder',
    mode: 'electron',
    rootPath: res.rootPath,
    files,
    writable: true,
  };
}

/**
 * Pick a single local file via Electron native dialog.
 */
export async function pickSingleFileElectron(title?: string): Promise<FolderSource | null> {
  if (!window.electronFS) return null;
  const res = await window.electronFS.pickFile(title);
  if (!res) return null;

  const content: FileContent = {
    isBinary: res.isBinary,
    text: res.text,
    bytes: res.base64 ? base64ToUint8Array(res.base64) : undefined,
    size: res.size,
    lastModified: res.lastModified,
  };

  return {
    name: res.name,
    kind: 'file',
    mode: 'electron',
    filePath: res.filePath,
    files: new Map([[res.name, content]]),
    writable: true,
  };
}

/**
 * Pick a single local file via Browser File System Access API (Chrome/Edge/Brave/Arc).
 */
export async function pickSingleFileFSA(
  slotId: 'current' | 'incoming'
): Promise<FolderSource | null> {
  if (!window.showOpenFilePicker) return null;
  try {
    const handles = await window.showOpenFilePicker({
      id: `diffforge-file-${slotId}`,
      multiple: false,
    });
    const fileHandle = handles[0];
    if (!fileHandle) return null;
    const file = await fileHandle.getFile();
    const content = await fileToFileContent(file, file.name);
    return {
      name: file.name,
      kind: 'file',
      mode: 'fsa',
      fileHandle,
      files: new Map([[file.name, content]]),
      writable: true,
    };
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null;
    throw err;
  }
}

/**
 * Universal fallback: read a single file from `<input type="file" />`.
 */
export async function readSingleFileFromInput(file: File): Promise<FolderSource> {
  const content = await fileToFileContent(file, file.name);
  return {
    name: file.name,
    kind: 'file',
    mode: 'input',
    files: new Map([[file.name, content]]),
    writable: false,
  };
}

/**
 * Recursively scan a FileSystemDirectoryHandle into a FolderSource.
 */
export async function readDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  ignorePatterns: string[]
): Promise<FolderSource> {
  const files = new Map<string, FileContent>();

  const walk = async (handle: FileSystemDirectoryHandle, prefix: string) => {
    const iter = (
      handle as FileSystemDirectoryHandle & {
        entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
      }
    ).entries();

    for await (const [name, entry] of iter) {
      const relPath = prefix ? `${prefix}/${name}` : name;
      if (shouldIgnorePath(relPath, ignorePatterns)) continue;

      if (entry.kind === 'directory') {
        await walk(entry as FileSystemDirectoryHandle, relPath);
      } else if (entry.kind === 'file') {
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          const content = await fileToFileContent(file, relPath);
          files.set(relPath, content);
        } catch {
          // Skip unreadable files gracefully
        }
      }
    }
  };

  await walk(dirHandle, '');

  return {
    name: dirHandle.name,
    mode: 'fsa',
    dirHandle,
    files,
    writable: true,
  };
}

/**
 * Pick a local folder via browser File System Access API (Chrome, Edge, Brave, Arc).
 */
export async function pickFolderFSA(
  slotId: 'current' | 'incoming',
  ignorePatterns: string[]
): Promise<FolderSource | null> {
  if (!window.showDirectoryPicker) return null;
  try {
    let dirHandle: FileSystemDirectoryHandle;
    try {
      dirHandle = await window.showDirectoryPicker({
        id: `diffforge-${slotId}`,
        mode: slotId === 'current' ? 'readwrite' : 'read',
      });
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      dirHandle = await window.showDirectoryPicker({
        id: `diffforge-${slotId}`,
        mode: 'read',
      });
    }
    return await readDirectoryHandle(dirHandle, ignorePatterns);
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null;
    throw err;
  }
}

/**
 * Universal fallback: read a folder from `<input type="file" webkitdirectory multiple />`.
 */
export async function readFolderFromInputFiles(
  fileList: FileList,
  ignorePatterns: string[]
): Promise<FolderSource | null> {
  if (!fileList || fileList.length === 0) return null;

  const files = new Map<string, FileContent>();
  let rootName = 'Selected Folder';

  for (let i = 0; i < fileList.length; i += 1) {
    const file = fileList[i];
    const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    let relPath = file.name;

    if (webkitPath && webkitPath.includes('/')) {
      const parts = webkitPath.split('/');
      if (i === 0 && parts[0]) {
        rootName = parts[0];
      }
      relPath = parts.slice(1).join('/');
    }

    if (!relPath || shouldIgnorePath(relPath, ignorePatterns)) continue;
    const content = await fileToFileContent(file, relPath);
    files.set(relPath, content);
  }

  return {
    name: rootName,
    mode: 'input',
    files,
    writable: false,
  };
}

interface WebkitEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: WebkitEntry[]) => void, err?: (e: unknown) => void) => void;
  };
}

/**
 * Read a dropped folder via Drag-and-Drop (uses FileSystemHandle when available, falls back to webkitGetAsEntry).
 */
export async function readFolderFromDrop(
  dataTransfer: DataTransfer,
  ignorePatterns: string[]
): Promise<FolderSource | null> {
  const items = Array.from(dataTransfer.items ?? []);
  if (items.length === 0) return null;

  // Prefer modern getAsFileSystemHandle() so direct save works on dropped folders too!
  for (const item of items) {
    const handleFn = (
      item as DataTransferItem & {
        getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
      }
    ).getAsFileSystemHandle;

    if (typeof handleFn === 'function') {
      try {
        const handle = await handleFn.call(item);
        if (handle && handle.kind === 'directory') {
          return await readDirectoryHandle(
            handle as FileSystemDirectoryHandle,
            ignorePatterns
          );
        }
      } catch {
        // Fall through to webkitGetAsEntry
      }
    }
  }

  // Fallback to webkitGetAsEntry()
  const entryFn = (
    items[0] as DataTransferItem & { webkitGetAsEntry?: () => WebkitEntry | null }
  ).webkitGetAsEntry;
  if (typeof entryFn !== 'function') return null;

  const rootEntry = entryFn.call(items[0]);
  if (!rootEntry || !rootEntry.isDirectory) return null;

  const files = new Map<string, FileContent>();

  const readAllEntries = (dirEntry: WebkitEntry): Promise<WebkitEntry[]> =>
    new Promise((resolve, reject) => {
      const reader = dirEntry.createReader?.();
      if (!reader) return resolve([]);
      const all: WebkitEntry[] = [];
      const readBatch = () => {
        reader.readEntries((batch) => {
          if (batch.length === 0) {
            resolve(all);
          } else {
            all.push(...batch);
            readBatch();
          }
        }, reject);
      };
      readBatch();
    });

  const walkEntry = async (entry: WebkitEntry, prefix: string) => {
    const children = await readAllEntries(entry);
    for (const child of children) {
      const relPath = prefix ? `${prefix}/${child.name}` : child.name;
      if (shouldIgnorePath(relPath, ignorePatterns)) continue;

      if (child.isDirectory) {
        await walkEntry(child, relPath);
      } else if (child.isFile && child.file) {
        const file = await new Promise<File>((res, rej) => child.file!(res, rej));
        const content = await fileToFileContent(file, relPath);
        files.set(relPath, content);
      }
    }
  };

  await walkEntry(rootEntry, '');

  return {
    name: rootEntry.name,
    kind: 'folder',
    mode: 'input',
    files,
    writable: false,
  };
}

/**
 * Auto-detect whether a dropped item is a directory or a single file and load it cleanly.
 */
export async function readDroppedSource(
  dataTransfer: DataTransfer,
  ignorePatterns: string[]
): Promise<FolderSource | null> {
  const items = Array.from(dataTransfer.items ?? []);

  // Prefer modern getAsFileSystemHandle() so both folder & single-file drops are writable!
  for (const item of items) {
    const handleFn = (
      item as DataTransferItem & {
        getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
      }
    ).getAsFileSystemHandle;

    if (typeof handleFn === 'function') {
      try {
        const handle = await handleFn.call(item);
        if (handle?.kind === 'directory') {
          const dirSource = await readDirectoryHandle(
            handle as FileSystemDirectoryHandle,
            ignorePatterns
          );
          return { ...dirSource, kind: 'folder' };
        }
        if (handle?.kind === 'file') {
          const fileHandle = handle as FileSystemFileHandle;
          const file = await fileHandle.getFile();
          const content = await fileToFileContent(file, file.name);
          return {
            name: file.name,
            kind: 'file',
            mode: 'fsa',
            fileHandle,
            files: new Map([[file.name, content]]),
            writable: true,
          };
        }
      } catch {
        // Fall back below
      }
    }
  }

  // Try folder drop fallback
  const folder = await readFolderFromDrop(dataTransfer, ignorePatterns);
  if (folder) return { ...folder, kind: 'folder' };

  // Fallback to single dropped File
  const file = dataTransfer.files?.[0];
  if (file) {
    return await readSingleFileFromInput(file);
  }

  return null;
}
