import { useState } from 'react';
import { FileCode2, Folder } from 'lucide-react';
import type { CompareMode, FolderSource } from '../types/diff';

interface EmptyStateProps {
  compareMode: CompareMode;
  currentFolder: FolderSource | null;
  incomingFolder: FolderSource | null;
  onCompareModeChange: (mode: CompareMode) => void;
  onPickCurrent: () => void;
  onPickIncoming: () => void;
  onDropSource: (slot: 'current' | 'incoming', dt: DataTransfer) => void;
  onLoadDemo: () => void;
}

export function EmptyState({
  compareMode,
  currentFolder,
  incomingFolder,
  onCompareModeChange,
  onPickCurrent,
  onPickIncoming,
  onDropSource,
  onLoadDemo,
}: EmptyStateProps) {
  const [dragOver, setDragOver] = useState<'current' | 'incoming' | null>(null);
  const isFile = compareMode === 'file';

  const bindDrop = (slot: 'current' | 'incoming') => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (dragOver !== slot) setDragOver(slot);
    },
    onDragLeave: () => {
      if (dragOver === slot) setDragOver(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(null);
      onDropSource(slot, e.dataTransfer);
    },
  });

  return (
    <main className="empty-landing scroller">
      <div className="launcher-box">
        <div className="launcher-head-row">
          <div className="launcher-head">
            <h1>{isFile ? 'Bandingkan File' : 'Bandingkan Folder'}</h1>
            <p>
              {isFile
                ? 'Pilih atau tarik dua file untuk membandingkan dan merge per blok perubahan.'
                : 'Pilih atau tarik dua folder untuk membandingkan isi hingga subfolder.'}
            </p>
          </div>
          <div className="segmented" role="tablist" aria-label="Pilih mode compare">
            <button
              type="button"
              role="tab"
              aria-selected={compareMode === 'folder'}
              className={compareMode === 'folder' ? 'active' : ''}
              onClick={() => onCompareModeChange('folder')}
            >
              Folder
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={compareMode === 'file'}
              className={compareMode === 'file' ? 'active' : ''}
              onClick={() => onCompareModeChange('file')}
            >
              File
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={compareMode === 'text'}
              className={compareMode === 'text' ? 'active' : ''}
              onClick={() => onCompareModeChange('text')}
            >
              Teks
            </button>
          </div>
        </div>

        <div className="drop-pair">
          <button
            type="button"
            className={`drop-slot ${dragOver === 'incoming' ? 'dragging' : ''}`}
            onClick={onPickIncoming}
            {...bindDrop('incoming')}
          >
            <span className="drop-slot-label">
              <span className="folder-dot incoming" aria-hidden="true" />
              Incoming (Left)
            </span>
            <span className="drop-slot-title">
              {incomingFolder
                ? incomingFolder.name
                : isFile
                ? 'Pilih file Incoming'
                : 'Pilih folder Incoming'}
            </span>
            <span className="drop-slot-meta">
              {incomingFolder
                ? isFile
                  ? 'File siap dibandingkan'
                  : `${incomingFolder.files.size} file dimuat`
                : isFile
                ? 'File pembanding / perubahan masuk'
                : 'Folder pembanding / perubahan masuk'}
            </span>
          </button>

          <button
            type="button"
            className={`drop-slot ${dragOver === 'current' ? 'dragging' : ''}`}
            onClick={onPickCurrent}
            {...bindDrop('current')}
          >
            <span className="drop-slot-label">
              <span className="folder-dot current" aria-hidden="true" />
              Current (Right)
            </span>
            <span className="drop-slot-title">
              {currentFolder
                ? currentFolder.name
                : isFile
                ? 'Pilih file Current'
                : 'Pilih folder Current'}
            </span>
            <span className="drop-slot-meta">
              {currentFolder
                ? isFile
                  ? currentFolder.writable
                    ? 'Siap tulis langsung ke disk'
                    : 'Read-only (Download)'
                  : `${currentFolder.files.size} file · ${
                      currentFolder.writable ? 'siap tulis langsung' : 'read-only (ZIP)'
                    }`
                : isFile
                ? 'File asal / tujuan penyimpanan merge'
                : 'Folder asal / tujuan penyimpanan merge'}
            </span>
          </button>
        </div>

        <div className="launcher-footer">
          <span>
            Mendukung drag &amp; drop {isFile ? 'file' : 'folder'} langsung dari Finder / Explorer.
          </span>
          <button type="button" className="btn btn-sm" onClick={onLoadDemo}>
            {isFile ? (
              <>
                <FileCode2 size={12} strokeWidth={1.75} />
                Muat Contoh File
              </>
            ) : (
              <>
                <Folder size={12} strokeWidth={1.75} />
                Muat Contoh Folder
              </>
            )}
          </button>
        </div>
      </div>
    </main>
  );
}
