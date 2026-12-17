# Changelog

Semua perubahan penting pada proyek **DiffForge** dicatat dalam file ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/), dan proyek ini mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [1.2.0] - 2026-12-17

### Added
- **Tombol Collapse / Expand All Folder di Sidebar**:
  - Tombol aksi cepat bergaya VS Code di samping kolom `Filter file…` untuk menutup seluruh folder di tree secara rekursif sekaligus (`Tutup semua folder`), dan otomatis berubah menjadi `Buka semua folder` saat semua folder sudah tertutup.
- **Tombol Beautify JSON di Mode Teks**:
  - Tombol `Beautify JSON` pada halaman Compare Teks untuk merapikan JSON object/array di kotak **Incoming (Left)** dan **Current (Right)** sekaligus dengan indentasi 2 spasi, lengkap dengan validasi dan notifikasi toast bila format JSON tidak valid.

## [1.1.0] - 2026-12-14

### Added
- **Status Verdict `Identical` & `Berbeda` secara Real-Time**:
  - Badge status langsung (`✓ Identical`, `Berbeda (spasi/baris baru)`, atau `Berbeda`) di mode **Teks** saat kedua kolom terisi, bahkan sebelum klik tombol **Bandingkan**.
  - Badge verdict `Identical` / `Berbeda` di header diff workspace serta banner hijau yang jelas menampilkan jumlah baris dan karakter saat konten sama persis.

### Changed
- Label header pada mode **Teks** kini menampilkan `Perbandingan Teks` (bukan `pasted.txt`), dan header kolom `Incoming (Left)` | `Current (Right)` tetap tampil meski isi identik.
- Konfigurasi Workbox PWA di `vite.config.ts` diperbarui dengan `cleanupOutdatedCaches`, `clientsClaim`, dan `skipWaiting` agar update versi baru lebih cepat aktif tanpa tertahan cache lama.

## [1.0.0] - 2026-12-14

### Added
- **Mode Perbandingan (`Folder | File | Teks`)**:
  - Compare folder-to-folder secara rekursif hingga seluruh subfolder/child lengkap dengan status (`M`, `A`, `D`, `=`), filter, pencarian path, deteksi file biner, dan pola ignore yang dapat dikonfigurasi.
  - Compare file-to-file langsung (meski nama file berbeda) dengan deteksi drag & drop otomatis.
  - Mode Quick Paste (`Teks`) untuk membandingkan teks, JSON, CSV, SQL, atau log tanpa file, dilengkapi contoh cepat, Copy Hasil, dan Download.
- **Git-Style Merge Resolution**:
  - Resolusi per blok perubahan (`Incoming`, `Current`, `Both`, `Inc + Cur`, `Edit`, `Reset`) dan aksi massal per file (`All Incoming`, `All Current`, `All Both`).
  - Tampilan `Split` dengan highlight perubahan tingkat kata (word-level), `Unified`, dan `Hasil` (live editable preview), serta navigasi keyboard (`Alt+↑` / `Alt+↓`).
- **Structured & Visual Diff Otomatis**:
  - **Semantic JSON Diff** (`JSON` tab) yang mengabaikan urutan key dan spasi dengan resolusi per key path.
  - **CSV / TSV Table Diff** (`Tabel` tab) per sel dengan opsi pencocokan kolom kunci (primary key).
  - **Visual Image Diff** (`Side-by-Side`, `Slider`, dan `Onion Skin`) untuk file gambar dan SVG.
- **Smart Auto-Resolve & AI Resolve**:
  - Mesin Auto-Resolve lokal 100% offline (`Safe Smart Merge`, `Prefer Incoming`, `Additive Only`) dengan live dry-run preview dan 1-click `Undo`.
  - AI Conflict Resolver (Ollama lokal / OpenAI / Gemini / Custom OpenAI-compatible) untuk batch maupun per blok perubahan.
- **Penyimpanan & Distribusi Desktop**:
  - Simpan langsung ke folder/file lokal via File System Access API & Electron IPC dengan dialog konfirmasi daftar operasi, plus Export ZIP dan Download file tunggal.
  - Dukungan PWA offline-capable dan konfigurasi Electron (`electron-builder`) untuk `.dmg`, `.exe`, dan `.AppImage`.
- **UI & Pengalaman Pengguna**:
  - Tema gelap/terang netral monokrom (mengikuti preferensi OS + toggle), tombol `Sesi Baru`, panduan penggunaan in-app (`?`), serta notifikasi toast pojok kanan bawah dengan live countdown line.

[1.2.0]: https://github.com/hoirilm/DiffForge/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/hoirilm/DiffForge/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/hoirilm/DiffForge/releases/tag/v1.0.0
