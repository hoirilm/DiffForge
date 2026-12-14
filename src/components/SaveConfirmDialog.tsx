import { useEffect, useRef } from 'react';
import { HardDriveDownload, X } from 'lucide-react';
import type { PlannedWriteOp } from '../types/diff';

interface SaveConfirmDialogProps {
  open: boolean;
  folderName: string;
  operations: PlannedWriteOp[];
  isSaving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function SaveConfirmDialog({
  open,
  folderName,
  operations,
  isSaving,
  onConfirm,
  onClose,
}: SaveConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="save-dialog-title"
      onClose={handleClose}
    >
      <div className="dialog-header">
        <h1 id="save-dialog-title">Terapkan Perubahan ke Folder Lokal?</h1>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={handleClose}
          disabled={isSaving}
          aria-label="Tutup dialog"
        >
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body">
        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Sebanyak <strong>{operations.length} operasi file</strong> akan diterapkan langsung ke
          folder Current <strong>{folderName}</strong>. Pastikan Anda sudah mem-review daftar file
          di bawah sebelum menyimpan.
        </p>

        <ul className="ops-list scroller">
          {operations.map((op) => (
            <li key={op.path} className="ops-item">
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {op.path}
              </span>
              <span className={`op-tag ${op.action}`}>
                {op.action === 'write' ? 'Update' : op.action === 'create' ? 'Create' : 'Delete'}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn"
          onClick={handleClose}
          disabled={isSaving}
          autoFocus
        >
          Batal
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onConfirm}
          disabled={isSaving || operations.length === 0}
        >
          <HardDriveDownload size={13} />
          {isSaving ? 'Menyimpan…' : `Terapkan ${operations.length} Perubahan`}
        </button>
      </div>
    </dialog>
  );
}
