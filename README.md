# DiffForge — Folder, File & Text Diff Checker with Git-Style Merge

Aplikasi diff & merge modern berbasis web (**React + TypeScript + Vite**) yang siap di-install sebagai **Desktop App** lewat **PWA** maupun dibungkus menjadi installer native (**Electron** `.dmg` / `.exe` / `.AppImage`).

## Fitur Utama

- **3 Mode Compare (`Folder | File | Teks`)**:
  - **Folder-to-Folder Rekursif**: Membandingkan seluruh isi folder beserta subfolder/child dengan status `M` (Modified), `A` (Added), `D` (Removed), roll-up progres per folder, filter status, pencarian path, dan pola ignore yang bisa diatur.
  - **File-to-File**: Bandingkan 2 file tunggal secara langsung (meskipun nama filenya berbeda) dengan drag & drop otomatis.
  - **Quick Paste (`Teks`)**: Paste langsung dua potongan teks, JSON, CSV, SQL, atau log tanpa perlu file/folder.
- **Git-Style Merge Resolution**: Pilih **Incoming**, **Current**, **Both**, **Inc + Cur**, atau **Edit Manual** per blok perubahan (hunk), atau terapkan sekaligus satu file, lengkap dengan mode **Split** (highlight tingkat kata), **Unified**, dan **Hasil** (live editable).
- **Structured & Visual Diff Otomatis**:
  - **Semantic JSON Diff (`JSON`)**: Mengabaikan urutan key & spasi, dengan resolve langsung per key path.
  - **CSV / TSV Table Diff (`Tabel`)**: Diff per sel dengan opsi pencocokan berdasarkan kolom kunci (primary key).
  - **Visual Image Diff**: Side-by-Side (beserta dimensi & ukuran), Slider geser, dan Onion Skin untuk gambar (`.png`, `.jpg`, `.webp`, `.gif`, `.svg`, dll.).
- **Smart Auto-Resolve & AI Resolve**:
  - **Aturan Lokal (100% Offline)**: Auto-resolve whitespace, penambahan murni, merge `import` / `.env` / `JSON` tanpa konflik dengan live dry-run preview & 1-click **Undo**.
  - **AI Resolve (Ollama Lokal / BYOK)**: Mendukung endpoint OpenAI-compatible (Ollama, OpenAI, Gemini, Custom) untuk membantu menyelesaikan konflik logika yang tersisa.
- **Simpan Langsung ke Disk + Export ZIP / Download**:
  - **Apply**: Menulis/membuat/menghapus file langsung ke folder atau file **Current** di komputer (File System Access API / Electron IPC) dengan dialog review konfirmasi.
  - **ZIP / Download / Copy**: Export seluruh folder hasil merge sebagai `.zip`, unduh file tunggal, atau salin hasil ke clipboard.

## Menjalankan Proyek

```bash
npm install

# Mode Web (Development)
npm run dev

# Build Web + PWA (Production)
npm run build
npm run preview

# Unit Tests
npm test

# Mode Desktop App (Electron)
npm run electron:dev

# Build Installer Desktop (.dmg / .exe / .AppImage)
npm run electron:build
```
