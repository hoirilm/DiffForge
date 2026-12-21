import {
  ArrowLeftRight,
  Copy,
  Download,
  FolderArchive,
  GitCompare,
  GitMerge,
  HardDriveDownload,
  HelpCircle,
  MonitorDown,
  Moon,
  Pencil,
  RotateCcw,
  Settings,
  Sun,
  Undo2,
} from 'lucide-react';
import type { CompareMode, FolderSource } from '../types/diff';

interface TopBarProps {
  compareMode: CompareMode;
  currentFolder: FolderSource | null;
  incomingFolder: FolderSource | null;
  pendingOpsCount: number;
  hasSession: boolean;
  canDirectSave: boolean;
  canUndoAuto: boolean;
  canPromptInstall: boolean;
  isInstalled: boolean;
  resolvedScheme: 'light' | 'dark';
  onCompareModeChange: (mode: CompareMode) => void;
  onPickCurrent: () => void;
  onPickIncoming: () => void;
  onSwapFolders: () => void;
  onResetSession: () => void;
  onLoadDemo: () => void;
  onOpenAutoResolve: () => void;
  onUndoAutoResolve: () => void;
  onEditTextInput?: () => void;
  onCopyMergedText?: () => void;
  onOpenSaveDialog: () => void;
  onExportPrimary: () => void;
  onOpenInstallInfo: () => void;
  onPromptInstall: () => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
  onToggleScheme: () => void;
}

export function TopBar({
  compareMode,
  currentFolder,
  incomingFolder,
  pendingOpsCount,
  hasSession,
  canDirectSave,
  canUndoAuto,
  canPromptInstall,
  isInstalled,
  resolvedScheme,
  onCompareModeChange,
  onPickCurrent,
  onPickIncoming,
  onSwapFolders,
  onResetSession,
  onLoadDemo,
  onOpenAutoResolve,
  onUndoAutoResolve,
  onEditTextInput,
  onCopyMergedText,
  onOpenSaveDialog,
  onExportPrimary,
  onOpenInstallInfo,
  onPromptInstall,
  onOpenHelp,
  onOpenSettings,
  onToggleScheme,
}: TopBarProps) {
  const unitLabel = compareMode === 'file' ? 'file' : 'folder';

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="brand-mark" aria-hidden="true">
          <GitCompare size={13} strokeWidth={1.75} />
        </div>
        <span className="brand-title">DiffForge</span>
        <div className="segmented" role="tablist" aria-label="Mode perbandingan">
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

      {compareMode !== 'text' ? (
        <div className="folder-bar">
          <button
            type="button"
            className="folder-picker-btn"
            onClick={onPickIncoming}
            title={`Pilih ${unitLabel} Incoming (Left)`}
          >
            <span className="folder-dot incoming" aria-hidden="true" />
            <span className="folder-tag">Incoming</span>
            <span className={`folder-name ${incomingFolder ? '' : 'placeholder'}`}>
              {incomingFolder ? incomingFolder.name : `Pilih ${unitLabel}…`}
            </span>
            {incomingFolder && compareMode === 'folder' && (
              <span className="folder-count">{incomingFolder.files.size}</span>
            )}
          </button>

          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onSwapFolders}
            disabled={!currentFolder && !incomingFolder}
            title={`Tukar isi ${unitLabel} Incoming & Current`}
            aria-label={`Tukar isi ${unitLabel} Incoming dan Current`}
          >
            <ArrowLeftRight size={13} strokeWidth={1.75} />
          </button>

          <button
            type="button"
            className="folder-picker-btn"
            onClick={onPickCurrent}
            title={`Pilih ${unitLabel} Current (Right)`}
          >
            <span className="folder-dot current" aria-hidden="true" />
            <span className="folder-tag">Current</span>
            <span className={`folder-name ${currentFolder ? '' : 'placeholder'}`}>
              {currentFolder ? currentFolder.name : `Pilih ${unitLabel}…`}
            </span>
            {currentFolder && compareMode === 'folder' && (
              <span className="folder-count">{currentFolder.files.size}</span>
            )}
          </button>
        </div>
      ) : (
        <div className="folder-bar">
          {hasSession && onEditTextInput && (
            <button type="button" className="btn" onClick={onEditTextInput}>
              <Pencil size={12} strokeWidth={1.75} />
              Edit Teks Input
            </button>
          )}
        </div>
      )}

      <div className="topbar-actions">
        {(currentFolder || incomingFolder) && (
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onResetSession}
            title="Reset / Sesi Baru"
            aria-label="Reset sesi baru"
          >
            <RotateCcw size={13} strokeWidth={1.75} />
          </button>
        )}

        {!hasSession && compareMode !== 'text' && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onLoadDemo}
            title={`Muat contoh ${unitLabel}`}
          >
            Demo
          </button>
        )}

        {hasSession && (
          <>
            <button
              type="button"
              className="btn"
              onClick={onOpenAutoResolve}
              title="Jalankan Smart Auto-Resolve (Aturan Lokal atau AI)"
            >
              <GitMerge size={13} strokeWidth={1.75} />
              Auto
            </button>

            {canUndoAuto && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onUndoAutoResolve}
                title="Batalkan hasil Auto-Resolve terakhir"
              >
                <Undo2 size={13} strokeWidth={1.75} />
                Undo
              </button>
            )}

            {compareMode === 'text' ? (
              onCopyMergedText && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onCopyMergedText}
                  title="Salin hasil merge ke clipboard"
                >
                  <Copy size={13} strokeWidth={1.75} />
                  Copy Hasil
                </button>
              )
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onOpenSaveDialog}
                disabled={!canDirectSave || pendingOpsCount === 0}
                title={
                  canDirectSave
                    ? `Tulis hasil merge langsung ke ${unitLabel} Current di komputer`
                    : `Mode saat ini read-only. Gunakan tombol ${
                        compareMode === 'file' ? 'Download' : 'ZIP'
                      }.`
                }
              >
                <HardDriveDownload size={13} strokeWidth={1.75} />
                Apply
                {pendingOpsCount > 0 && compareMode === 'folder' && (
                  <span className="btn-count">({pendingOpsCount})</span>
                )}
              </button>
            )}

            <button
              type="button"
              className="btn"
              onClick={onExportPrimary}
              title={
                compareMode === 'folder'
                  ? 'Download seluruh folder hasil merge sebagai ZIP'
                  : 'Download hasil merge sebagai file'
              }
            >
              {compareMode === 'folder' ? (
                <>
                  <FolderArchive size={13} strokeWidth={1.75} />
                  ZIP
                </>
              ) : (
                <>
                  <Download size={13} strokeWidth={1.75} />
                  Download
                </>
              )}
            </button>
          </>
        )}

        <span className="topbar-divider" aria-hidden="true" />

        {!isInstalled && (
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={canPromptInstall ? onPromptInstall : onOpenInstallInfo}
            title="Install sebagai Aplikasi Desktop (PWA / Electron)"
            aria-label="Install Aplikasi Desktop"
          >
            {canPromptInstall ? (
              <Download size={14} strokeWidth={1.75} />
            ) : (
              <MonitorDown size={14} strokeWidth={1.75} />
            )}
          </button>
        )}

        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={onOpenHelp}
          title="Panduan cara pakai aplikasi (?)"
          aria-label="Panduan cara pakai"
        >
          <HelpCircle size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={onOpenSettings}
          title="Pengaturan Ignore & Diff"
          aria-label="Pengaturan"
        >
          <Settings size={14} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={onToggleScheme}
          title={resolvedScheme === 'dark' ? 'Tema terang' : 'Tema gelap'}
          aria-label={resolvedScheme === 'dark' ? 'Beralih ke tema terang' : 'Beralih ke tema gelap'}
        >
          {resolvedScheme === 'dark' ? (
            <Sun size={14} strokeWidth={1.75} />
          ) : (
            <Moon size={14} strokeWidth={1.75} />
          )}
        </button>
      </div>
    </header>
  );
}
