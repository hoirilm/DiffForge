import { useEffect, useRef } from 'react';
import { MonitorDown, Terminal, X } from 'lucide-react';

interface InstallGuideDialogProps {
  open: boolean;
  onClose: () => void;
}

export function InstallGuideDialog({ open, onClose }: InstallGuideDialogProps) {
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
      aria-labelledby="install-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="install-dialog-title">Install DiffForge sebagai Aplikasi Desktop</h1>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={handleClose}
          aria-label="Tutup panduan instalasi"
        >
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body">
        <div
          style={{
            padding: 12,
            borderRadius: 6,
            background: 'var(--bg-chrome)',
            border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 6 }}>
            <MonitorDown size={14} />
            Cara 1: Install Langsung dari Browser (PWA Offline)
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <li>
              <strong>Chrome / Edge / Brave / Arc:</strong> Klik ikon <em>Install</em> di sebelah
              kanan address bar (atau menu ⋮ → <em>Save and Share → Install DiffForge</em>).
            </li>
            <li>
              <strong>Safari (macOS):</strong> Pilih menu <em>File → Add to Dock…</em>
            </li>
            <li>
              Berjalan dalam jendela desktop mandiri dan tetap aktif saat offline.
            </li>
          </ul>
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 6,
            background: 'var(--bg-chrome)',
            border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 6 }}>
            <Terminal size={14} />
            Cara 2: Build Installer Desktop Native (Electron)
          </div>
          <p style={{ margin: '0 0 8px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Project ini sudah dilengkapi Electron &amp; electron-builder untuk menghasilkan
            installer <code>.dmg</code> (macOS), <code>.exe</code> (Windows), atau{' '}
            <code>.AppImage</code> (Linux) dengan akses filesystem native penuh:
          </p>
          <pre
            style={{
              margin: 0,
              padding: '8px 10px',
              borderRadius: 4,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11.5,
              overflowX: 'auto',
            }}
          >{`npm run electron:dev      # Jalankan desktop app langsung
npm run electron:build    # Build installer .dmg / .exe / .AppImage`}</pre>
        </div>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn btn-primary" onClick={handleClose} autoFocus>
          Mengerti
        </button>
      </div>
    </dialog>
  );
}
