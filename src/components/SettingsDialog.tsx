import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_IGNORE_PATTERNS } from '../engine/folderTree';
import type { DiffSettings } from '../types/diff';

interface SettingsDialogProps {
  open: boolean;
  settings: DiffSettings;
  onSave: (next: DiffSettings) => void;
  onClose: () => void;
}

export function SettingsDialog({ open, settings, onSave, onClose }: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [ignoreText, setIgnoreText] = useState(settings.ignorePatterns.join('\n'));
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(settings.ignoreWhitespace);
  const [contextLines, setContextLines] = useState(settings.contextLines);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setIgnoreText(settings.ignorePatterns.join('\n'));
      setIgnoreWhitespace(settings.ignoreWhitespace);
      setContextLines(settings.contextLines);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, settings]);

  // Light-dismiss fallback for browsers without native closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const patterns = ignoreText
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    onSave({
      ...settings,
      ignorePatterns: patterns,
      ignoreWhitespace,
      contextLines: Math.max(0, Math.min(20, Number(contextLines) || 3)),
    });
    handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="settings-dialog-title">Pengaturan Diff &amp; Folder Ignore</h1>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={handleClose}
          aria-label="Tutup pengaturan"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="dialog-body">
          <label className="field-label">
            <span>Pola Folder / File yang Diabaikan (satu per baris)</span>
            <span className="field-hint">
              Mendukung nama folder/file persis (mis. <code>node_modules</code>, <code>.git</code>)
              atau wildcard (mis. <code>*.log</code>, <code>*.lock</code>).
            </span>
            <textarea
              className="field-textarea scroller"
              rows={6}
              value={ignoreText}
              onChange={(e) => setIgnoreText(e.target.value)}
              autoFocus
            />
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={ignoreWhitespace}
              onChange={(e) => setIgnoreWhitespace(e.target.checked)}
            />
            Abaikan perbedaan spasi / indentasi (Ignore Whitespace)
          </label>

          <label className="field-label">
            <span>Jumlah Baris Konteks Sekitar Perubahan</span>
            <input
              type="number"
              className="field-input"
              min={0}
              max={20}
              value={contextLines}
              onChange={(e) => setContextLines(Number(e.target.value))}
              style={{ width: 100 }}
            />
          </label>
        </div>

        <div className="dialog-footer">
          <button
            type="button"
            className="btn btn-ghost"
            style={{ marginRight: 'auto' }}
            onClick={() => setIgnoreText(DEFAULT_IGNORE_PATTERNS.join('\n'))}
          >
            Reset Default
          </button>
          <button type="button" className="btn" onClick={handleClose}>
            Batal
          </button>
          <button type="submit" className="btn btn-primary">
            Simpan Pengaturan
          </button>
        </div>
      </form>
    </dialog>
  );
}
