import JSZip from 'jszip';
import { buildMergedText } from './diffEngine';
import type {
  FileDiffItem,
  FileResolutionState,
  FolderSource,
  PlannedWriteOp,
} from '../types/diff';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Compute the exact list of file writes/creates/deletes that would update the Current folder
 * based on the user's merge choices.
 */
export function planFolderOperations(
  files: FileDiffItem[],
  resolutions: Record<string, FileResolutionState>
): PlannedWriteOp[] {
  const ops: PlannedWriteOp[] = [];

  for (const file of files) {
    const res = resolutions[file.path];
    if (!res) continue;

    if (file.status === 'modified') {
      if (file.isBinary) {
        if (res.fileAction === 'incoming' && file.incoming?.bytes) {
          ops.push({
            path: file.path,
            action: 'write',
            isBinary: true,
            bytes: file.incoming.bytes,
            reason: 'Replace binary with Incoming',
          });
        }
        continue;
      }

      const merged = buildMergedText(file, res);
      const original = file.current?.text ?? '';
      if (merged !== original) {
        ops.push({
          path: file.path,
          action: 'write',
          isBinary: false,
          text: merged,
          reason: 'Apply merged hunks',
        });
      }
      continue;
    }

    if (file.status === 'added' && res.fileAction === 'incoming' && file.incoming) {
      ops.push({
        path: file.path,
        action: 'create',
        isBinary: file.isBinary,
        text: file.isBinary ? undefined : file.incoming.text ?? '',
        bytes: file.isBinary ? file.incoming.bytes : undefined,
        reason: 'Copy new file from Incoming',
      });
      continue;
    }

    if (file.status === 'removed' && res.fileAction === 'delete') {
      ops.push({
        path: file.path,
        action: 'delete',
        isBinary: file.isBinary,
        reason: 'Delete Current-only file',
      });
    }
  }

  return ops;
}

/**
 * Apply planned operations directly to the Current folder or single Current file on disk
 * (Electron IPC or Browser File System Access API).
 */
export async function applyOperationsToLocalFolder(
  currentSource: FolderSource,
  operations: PlannedWriteOp[]
): Promise<{ written: number; deleted: number }> {
  if (operations.length === 0) {
    return { written: 0, deleted: 0 };
  }

  // Single-file direct write mode
  if (currentSource.kind === 'file') {
    const op = operations[0];
    if (!op || op.action === 'delete') return { written: 0, deleted: 0 };

    if (currentSource.mode === 'electron' && currentSource.filePath && window.electronFS) {
      await window.electronFS.writeSingleFile(currentSource.filePath, {
        isBinary: op.isBinary,
        text: op.text,
        base64: op.bytes ? uint8ArrayToBase64(op.bytes) : undefined,
      });
      return { written: 1, deleted: 0 };
    }

    if (currentSource.mode === 'fsa' && currentSource.fileHandle) {
      const fileHandle = currentSource.fileHandle as FileSystemFileHandle & {
        queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
        requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
      };

      if (fileHandle.queryPermission && fileHandle.requestPermission) {
        const perm = await fileHandle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          const req = await fileHandle.requestPermission({ mode: 'readwrite' });
          if (req !== 'granted') {
            throw new Error('Izin tulis (readwrite) ke file ditolak oleh browser.');
          }
        }
      }

      const writable = await fileHandle.createWritable();
      if (op.isBinary && op.bytes) {
        const copy = new Uint8Array(op.bytes.byteLength);
        copy.set(op.bytes);
        await writable.write(copy);
      } else {
        await writable.write(op.text ?? '');
      }
      await writable.close();
      return { written: 1, deleted: 0 };
    }

    throw new Error(
      'File Current tidak mendukung penyimpanan langsung di mode ini. Gunakan tombol Download.'
    );
  }

  if (currentSource.mode === 'electron' && currentSource.rootPath && window.electronFS) {
    const payload = operations.map((op) => ({
      path: op.path,
      action: op.action,
      isBinary: op.isBinary,
      text: op.text,
      base64: op.bytes ? uint8ArrayToBase64(op.bytes) : undefined,
    }));
    return await window.electronFS.applyOperations(currentSource.rootPath, payload);
  }

  if (currentSource.mode === 'fsa' && currentSource.dirHandle) {
    const dirHandle = currentSource.dirHandle as FileSystemDirectoryHandle & {
      queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
      requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
    };

    if (dirHandle.queryPermission && dirHandle.requestPermission) {
      const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        const req = await dirHandle.requestPermission({ mode: 'readwrite' });
        if (req !== 'granted') {
          throw new Error('Izin tulis (readwrite) ke folder ditolak oleh browser.');
        }
      }
    }

    let written = 0;
    let deleted = 0;

    for (const op of operations) {
      const parts = op.path.split('/');
      const fileName = parts.pop()!;

      if (op.action === 'delete') {
        let parent: FileSystemDirectoryHandle = dirHandle;
        let found = true;
        for (const folder of parts) {
          try {
            parent = await parent.getDirectoryHandle(folder, { create: false });
          } catch {
            found = false;
            break;
          }
        }
        if (found) {
          await parent.removeEntry(fileName);
          deleted += 1;
        }
      } else {
        let parent: FileSystemDirectoryHandle = dirHandle;
        for (const folder of parts) {
          parent = await parent.getDirectoryHandle(folder, { create: true });
        }
        const fileHandle = await parent.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        if (op.isBinary && op.bytes) {
          const copy = new Uint8Array(op.bytes.byteLength);
          copy.set(op.bytes);
          await writable.write(copy);
        } else {
          await writable.write(op.text ?? '');
        }
        await writable.close();
        written += 1;
      }
    }

    return { written, deleted };
  }

  throw new Error(
    'Folder Current tidak mendukung penyimpanan langsung di mode ini. Gunakan tombol Export ZIP.'
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Export the full merged folder (respecting every file/hunk resolution) as a downloadable ZIP archive.
 */
export async function exportMergedFolderAsZip(
  folderName: string,
  files: FileDiffItem[],
  resolutions: Record<string, FileResolutionState>
): Promise<{ fileCount: number; filename: string }> {
  const zip = new JSZip();
  let fileCount = 0;

  for (const file of files) {
    const res = resolutions[file.path];

    if (file.status === 'removed') {
      if (res?.fileAction === 'delete') continue;
      if (file.current) {
        if (file.current.isBinary && file.current.bytes) {
          zip.file(file.path, file.current.bytes);
        } else {
          zip.file(file.path, file.current.text ?? '');
        }
        fileCount += 1;
      }
      continue;
    }

    if (file.status === 'added') {
      if (res?.fileAction === 'incoming' && file.incoming) {
        if (file.incoming.isBinary && file.incoming.bytes) {
          zip.file(file.path, file.incoming.bytes);
        } else {
          zip.file(file.path, file.incoming.text ?? '');
        }
        fileCount += 1;
      }
      continue;
    }

    if (file.status === 'unchanged') {
      const src = file.current ?? file.incoming;
      if (src) {
        if (src.isBinary && src.bytes) {
          zip.file(file.path, src.bytes);
        } else {
          zip.file(file.path, src.text ?? '');
        }
        fileCount += 1;
      }
      continue;
    }

    // Modified file
    if (file.isBinary) {
      const chosen = res?.fileAction === 'incoming' ? file.incoming : file.current;
      if (chosen?.bytes) {
        zip.file(file.path, chosen.bytes);
        fileCount += 1;
      }
    } else {
      const mergedText = buildMergedText(file, res);
      zip.file(file.path, mergedText);
      fileCount += 1;
    }
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const safeName = folderName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'merged-folder';
  const filename = `${safeName}-merged.zip`;
  triggerDownload(blob, filename);
  return { fileCount, filename };
}

/**
 * Download the merged output of a single file.
 */
export function downloadSingleMergedFile(
  file: FileDiffItem,
  resolution?: FileResolutionState
): void {
  if (file.isBinary) {
    const src =
      resolution?.fileAction === 'incoming'
        ? file.incoming ?? file.current
        : file.current ?? file.incoming;
    if (!src?.bytes) return;
    const copy = new Uint8Array(src.bytes.byteLength);
    copy.set(src.bytes);
    triggerDownload(new Blob([copy]), file.name);
    return;
  }

  const text = buildMergedText(file, resolution);
  triggerDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }), file.name);
}
