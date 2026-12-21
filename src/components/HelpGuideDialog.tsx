import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface HelpGuideDialogProps {
  open: boolean;
  onClose: () => void;
}

export function HelpGuideDialog({ open, onClose }: HelpGuideDialogProps) {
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

  return (
    <dialog
      ref={dialogRef}
      className="dialog-wide"
      aria-labelledby="help-dialog-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="help-dialog-title">Panduan Penggunaan DiffForge</h1>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={handleClose}
          aria-label="Tutup panduan"
        >
          <X size={15} />
        </button>
      </div>

      <div className="dialog-body scroller">
        <section className="guide-section">
          <h2>1. Pilih Mode Folder, File, atau Teks</h2>
          <ul>
            <li>
              Pilih mode <strong>Folder</strong> (rekursif beserta subfolder),{' '}
              <strong>File</strong> (2 file tunggal, meski nama berbeda), atau{' '}
              <strong>Teks</strong> (paste langsung teks, JSON, CSV, SQL, atau log tanpa file)
              lewat switch di bar atas.
            </li>
            <li>
              <strong>Incoming (Left)</strong>: folder/file pembanding atau perubahan masuk.
            </li>
            <li>
              <strong>Current (Right)</strong>: folder/file Anda saat ini yang menjadi tujuan
              penyimpanan hasil merge.
            </li>
            <li>
              Klik tombol pemilih di bar atas atau tarik langsung (drag &amp; drop) dari
              Finder/Explorer. Gunakan <code>⇄</code> untuk menukar isi, atau{' '}
              <strong>Sesi Baru</strong> untuk mengulang.
            </li>
          </ul>
        </section>

        <section className="guide-section">
          <h2>2. Membaca Struktur Folder &amp; Status File</h2>
          <div className="guide-legend">
            <div>
              <span className="status-letter modified">M</span>
              <span>File ada di kedua folder dengan isi berbeda.</span>
            </div>
            <div>
              <span className="status-letter added">A</span>
              <span>File baru, hanya ada di Incoming (bisa disalin atau diabaikan).</span>
            </div>
            <div>
              <span className="status-letter removed">D</span>
              <span>Hanya ada di Current (bisa dipertahankan atau dihapus).</span>
            </div>
          </div>
          <p>
            Angka di samping folder (mis. <code>2/5</code>) menunjukkan progres file berubah yang
            sudah Anda resolve di dalam folder dan seluruh subfolder-nya.
          </p>
        </section>

        <section className="guide-section">
          <h2>3. Resolve Perubahan (Ala Git Merge)</h2>
          <ul>
            <li>
              Di setiap blok perubahan, pilih <strong>Incoming</strong>, <strong>Current</strong>,{' '}
              <strong>Both</strong> (Current lalu Incoming), <strong>Inc + Cur</strong>, atau{' '}
              <strong>Edit</strong> manual.
            </li>
            <li>
              Gunakan <strong>All Incoming</strong>, <strong>All Current</strong>, atau{' '}
              <strong>All Both</strong> di bar atas editor untuk menerapkan sekaligus ke seluruh
              blok dalam satu file.
            </li>
            <li>
              Pindah tampilan antara <strong>Split</strong>, <strong>Unified</strong>,{' '}
              <strong>Hasil</strong>, serta tampilan otomatis <strong>JSON</strong> (semantic diff
              tanpa peduli urutan key), <strong>Tabel</strong> (diff per sel CSV/TSV dengan kolom
              kunci), dan <strong>Visual Image Diff</strong> (Side-by-Side, Slider, Onion Skin untuk
              file gambar/SVG).
            </li>
            <li>
              Klik <strong>Auto-Resolve</strong> di bar atas untuk menyelesaikan perubahan aman
              secara otomatis (<em>whitespace</em>, penambahan murni, merge <code>import</code> /{' '}
              <code>.env</code> / <code>JSON</code>) dengan preview sebelum diterapkan dan tombol{' '}
              <strong>Undo</strong>, atau gunakan tab <strong>AI Resolve</strong> (Ollama lokal /
              BYOK) serta tombol <strong>AI</strong> di tiap blok konflik.
            </li>
          </ul>
        </section>

        <section className="guide-section">
          <h2>4. Menyimpan Hasil Merge</h2>
          <ul>
            <li>
              <strong>Apply</strong>: menulis, membuat, atau menghapus file langsung ke folder{' '}
              <strong>Current</strong> di disk (Chrome, Edge, Brave, Arc, atau aplikasi desktop
              Electron). Daftar perubahan selalu ditampilkan untuk konfirmasi sebelum ditulis.
            </li>
            <li>
              <strong>ZIP</strong>: mengunduh seluruh isi folder hasil merge sebagai arsip{' '}
              <code>.zip</code> (berfungsi di semua browser tanpa mengubah file asli).
            </li>
            <li>
              <strong>File</strong>: mengunduh hasil merge untuk satu file yang sedang dibuka.
            </li>
          </ul>
        </section>

        <section className="guide-section">
          <h2>5. Pintasan Keyboard</h2>
          <div className="shortcut-list">
            <div className="shortcut-row">
              <span>Cari teks spesifik di dalam input / diff</span>
              <span>
                <kbd>Cmd/Ctrl</kbd> + <kbd>F</kbd>
              </span>
            </div>
            <div className="shortcut-row">
              <span>Lompat ke blok perubahan berikutnya / sebelumnya</span>
              <span>
                <kbd>Alt</kbd> + <kbd>↓</kbd> / <kbd>↑</kbd>
              </span>
            </div>
            <div className="shortcut-row">
              <span>Buka panduan penggunaan ini</span>
              <span>
                <kbd>?</kbd>
              </span>
            </div>
            <div className="shortcut-row">
              <span>Tutup dialog aktif</span>
              <span>
                <kbd>Esc</kbd>
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn btn-primary" onClick={handleClose} autoFocus>
          Tutup
        </button>
      </div>
    </dialog>
  );
}
