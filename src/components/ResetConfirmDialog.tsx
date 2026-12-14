import { useEffect, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';

interface ResetConfirmDialogProps {
  open: boolean;
  pendingOpsCount: number;
  onConfirm: () => void;
  onClose: () => void;
}

export function ResetConfirmDialog({
  open,
  pendingOpsCount,
  onConfirm,
  onClose,
}: ResetConfirmDialogProps) {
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
      aria-labelledby="reset-dialog-title"
      onClose={handleClose}
    >
      <div className="dialog-header">
        <h1 id="reset-dialog-title">Mulai Sesi Baru?</h1>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={handleClose}
          aria-label="Tutup dialog"
        >
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body">
        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Masih ada <strong>{pendingOpsCount} perubahan merge</strong> yang belum disimpan ke folder
          atau di-export ke ZIP. Mereset sesi akan menghapus pilihan merge saat ini dan kembali ke
          halaman pemilihan folder.
        </p>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn" onClick={handleClose} autoFocus>
          Batal
        </button>
        <button type="button" className="btn btn-danger active" onClick={onConfirm}>
          <RotateCcw size={14} />
          Ya, Reset Sesi
        </button>
      </div>
    </dialog>
  );
}
