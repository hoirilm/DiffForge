import { useEffect, useMemo, useRef, useState } from 'react';
import { GitMerge, X } from 'lucide-react';
import { AI_PROVIDER_DEFAULTS, isAiConfigReady } from '../engine/aiResolver';
import { runSmartAutoResolve } from '../engine/smartResolver';
import type {
  AiConfig,
  AiProviderPreset,
  FileDiffItem,
  FileResolutionState,
  SmartPreset,
  SmartResolveOptions,
} from '../types/diff';

export type AutoResolveTab = 'smart' | 'ai';

interface AutoResolveDialogProps {
  open: boolean;
  initialTab: AutoResolveTab;
  files: FileDiffItem[];
  activeFile: FileDiffItem | null;
  resolutions: Record<string, FileResolutionState>;
  aiConfig: AiConfig;
  aiRunning: boolean;
  aiProgress: { done: number; total: number; currentFile?: string } | null;
  onSaveAiConfig: (next: AiConfig) => void;
  onRunSmartResolve: (options: SmartResolveOptions) => void;
  onRunAiResolve: (scope: 'active' | 'all', config: AiConfig) => void;
  onCancelAiResolve: () => void;
  onClose: () => void;
}

const PRESETS: Array<{ id: SmartPreset; title: string; desc: string }> = [
  {
    id: 'safe',
    title: 'Safe Smart Merge (Direkomendasikan)',
    desc: 'Auto-resolve whitespace, penambahan murni, merge import/.env/JSON tanpa konflik. Konflik logika asli dibiarkan Pending.',
  },
  {
    id: 'prefer-incoming',
    title: 'Prefer Incoming (Update / Sync)',
    desc: 'Ambil semua perubahan dari Incoming untuk blok yang masih pending. File khusus Current tetap aman (tidak dihapus).',
  },
  {
    id: 'additive-only',
    title: 'Additive Only (Pertahankan Current)',
    desc: 'Pertahankan seluruh kode Current yang sudah ada, hanya terima tambahan baris/file baru dari Incoming.',
  },
];

export function AutoResolveDialog({
  open,
  initialTab,
  files,
  activeFile,
  resolutions,
  aiConfig,
  aiRunning,
  aiProgress,
  onSaveAiConfig,
  onRunSmartResolve,
  onRunAiResolve,
  onCancelAiResolve,
  onClose,
}: AutoResolveDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<AutoResolveTab>(initialTab);

  // Smart rules options
  const [preset, setPreset] = useState<SmartPreset>('safe');
  const [copyNewIncomingFiles, setCopyNewIncomingFiles] = useState(true);
  const [keepCurrentOnlyFiles, setKeepCurrentOnlyFiles] = useState(true);
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  // AI form state
  const [draftAi, setDraftAi] = useState<AiConfig>(aiConfig);
  const [aiScope, setAiScope] = useState<'active' | 'all'>('all');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setTab(initialTab);
      setDraftAi(aiConfig);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, initialTab, aiConfig]);

  // Light-dismiss fallback when not running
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
      if (!aiRunning && pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [aiRunning]);

  const smartOptions = useMemo<SmartResolveOptions>(
    () => ({
      preset,
      copyNewIncomingFiles,
      keepCurrentOnlyFiles,
      overwriteExisting,
    }),
    [preset, copyNewIncomingFiles, keepCurrentOnlyFiles, overwriteExisting]
  );

  const dryRun = useMemo(
    () => runSmartAutoResolve(files, resolutions, smartOptions),
    [files, resolutions, smartOptions]
  );

  // Count pending text hunks for AI Resolve
  const pendingCounts = useMemo(() => {
    let activePending = 0;
    let totalPending = 0;
    for (const f of files) {
      if (f.status !== 'modified' || f.isBinary) continue;
      const res = resolutions[f.path];
      if (res?.manualOverrideText !== undefined) continue;
      for (const seg of f.segments) {
        if (seg.type !== 'change') continue;
        const c = res?.hunkChoices[seg.id]?.choice;
        if (!c || c === 'unresolved') {
          totalPending += 1;
          if (activeFile && f.path === activeFile.path) activePending += 1;
        }
      }
    }
    return { activePending, totalPending };
  }, [files, activeFile, resolutions]);

  const handleClose = () => {
    if (aiRunning) return;
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose();
  };

  const handleProviderChange = (provider: AiProviderPreset) => {
    const def = AI_PROVIDER_DEFAULTS[provider];
    setDraftAi((prev) => ({
      ...prev,
      provider,
      baseUrl: def.baseUrl,
      model: def.defaultModel,
    }));
  };

  const breakdownTags = [
    dryRun.breakdown.whitespace > 0 && `whitespace: ${dryRun.breakdown.whitespace}`,
    dryRun.breakdown.pureAddition > 0 && `addition: ${dryRun.breakdown.pureAddition}`,
    dryRun.breakdown.importMerge > 0 && `import: ${dryRun.breakdown.importMerge}`,
    dryRun.breakdown.envMerge > 0 && `env: ${dryRun.breakdown.envMerge}`,
    dryRun.breakdown.jsonMerge > 0 && `json: ${dryRun.breakdown.jsonMerge}`,
    dryRun.breakdown.presetRule > 0 && `preset: ${dryRun.breakdown.presetRule}`,
    dryRun.breakdown.newFilesCopied > 0 && `salin file: ${dryRun.breakdown.newFilesCopied}`,
    dryRun.breakdown.currentFilesKept > 0 && `tahan file: ${dryRun.breakdown.currentFilesKept}`,
  ].filter(Boolean) as string[];

  const aiReady = isAiConfigReady(draftAi);
  const aiTargetCount =
    aiScope === 'active' ? pendingCounts.activePending : pendingCounts.totalPending;

  return (
    <dialog
      ref={dialogRef}
      className="dialog-wide"
      aria-labelledby="auto-resolve-title"
      onClose={handleClose}
      {...({ closedby: aiRunning ? 'none' : 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h1 id="auto-resolve-title">Smart Auto-Resolve</h1>
          <div className="segmented" role="tablist" aria-label="Mode Auto-Resolve">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'smart'}
              className={tab === 'smart' ? 'active' : ''}
              disabled={aiRunning}
              onClick={() => setTab('smart')}
            >
              Aturan Lokal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ai'}
              className={tab === 'ai' ? 'active' : ''}
              disabled={aiRunning}
              onClick={() => setTab('ai')}
            >
              AI Resolve
            </button>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={handleClose}
          disabled={aiRunning}
          aria-label="Tutup dialog"
        >
          <X size={15} />
        </button>
      </div>

      {tab === 'smart' ? (
        <>
          <div className="dialog-body scroller">
            <div className="preset-list" role="radiogroup" aria-label="Strategi Auto-Resolve">
              {PRESETS.map((p) => (
                <label
                  key={p.id}
                  className={`preset-option ${preset === p.id ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="smart-preset"
                    checked={preset === p.id}
                    onChange={() => setPreset(p.id)}
                  />
                  <div>
                    <div className="preset-title">{p.title}</div>
                    <div className="preset-desc">{p.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={copyNewIncomingFiles}
                  onChange={(e) => setCopyNewIncomingFiles(e.target.checked)}
                />
                Otomatis salin file baru dari Incoming (status A)
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={keepCurrentOnlyFiles}
                  onChange={(e) => setKeepCurrentOnlyFiles(e.target.checked)}
                />
                Otomatis pertahankan file khusus Current (status D, tidak pernah auto-hapus)
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                Timpa pilihan hunk/file yang sebelumnya sudah dipilih
              </label>
            </div>

            <div className="dryrun-box">
              <div className="dryrun-main">
                <span>
                  Akan menyelesaikan{' '}
                  <strong>
                    {dryRun.resolvedHunks} blok &amp; {dryRun.resolvedFiles} file
                  </strong>
                </span>
                <span className="dryrun-pending">
                  {dryRun.remainingConflicts} konflik tersisa
                </span>
              </div>
              {breakdownTags.length > 0 && (
                <div className="dryrun-breakdown">{breakdownTags.join(' · ')}</div>
              )}
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn" onClick={handleClose}>
              Batal
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={dryRun.resolvedHunks === 0 && dryRun.resolvedFiles === 0}
              onClick={() => {
                onRunSmartResolve(smartOptions);
                handleClose();
              }}
              autoFocus
            >
              <GitMerge size={13} />
              Terapkan Auto-Resolve
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="dialog-body scroller">
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Gunakan model AI lokal (<strong>Ollama / LM Studio</strong>) atau API key Anda sendiri
              (BYOK) untuk membantu menyelesaikan konflik logika yang masih <strong>Pending</strong>.
              Hasilnya tetap bisa Anda review atau Undo sebelum disimpan ke disk.
            </p>

            <label className="field-label">
              <span>Provider</span>
              <select
                className="field-input"
                value={draftAi.provider}
                disabled={aiRunning}
                onChange={(e) => handleProviderChange(e.target.value as AiProviderPreset)}
              >
                {(Object.keys(AI_PROVIDER_DEFAULTS) as AiProviderPreset[]).map((key) => (
                  <option key={key} value={key}>
                    {AI_PROVIDER_DEFAULTS[key].label}
                  </option>
                ))}
              </select>
            </label>

            <div className="field-grid-2">
              <label className="field-label">
                <span>Base URL (OpenAI-compatible)</span>
                <input
                  type="url"
                  className="field-input"
                  value={draftAi.baseUrl}
                  disabled={aiRunning}
                  onChange={(e) => setDraftAi((p) => ({ ...p, baseUrl: e.target.value }))}
                  placeholder="http://localhost:11434/v1"
                />
              </label>

              <label className="field-label">
                <span>Model</span>
                <input
                  type="text"
                  className="field-input"
                  value={draftAi.model}
                  disabled={aiRunning}
                  onChange={(e) => setDraftAi((p) => ({ ...p, model: e.target.value }))}
                  placeholder="qwen2.5-coder:7b"
                />
              </label>
            </div>

            <label className="field-label">
              <span>
                API Key{' '}
                {AI_PROVIDER_DEFAULTS[draftAi.provider].requiresKey ? '(Wajib)' : '(Opsional untuk lokal)'}
              </span>
              <input
                type="password"
                className="field-input"
                value={draftAi.apiKey}
                disabled={aiRunning}
                onChange={(e) => setDraftAi((p) => ({ ...p, apiKey: e.target.value }))}
                placeholder={
                  AI_PROVIDER_DEFAULTS[draftAi.provider].requiresKey
                    ? 'sk-... / AIza...'
                    : 'Kosongkan jika menggunakan Ollama lokal'
                }
              />
              <span className="field-hint">
                Hanya disimpan di browser lokal Anda (localStorage). Untuk Ollama lokal, pastikan
                CORS diaktifkan jika mengakses dari browser (<code>OLLAMA_ORIGINS=*</code>).
              </span>
            </label>

            <label className="field-label">
              <span>Instruksi Tambahan (Opsional)</span>
              <input
                type="text"
                className="field-input"
                value={draftAi.customInstructions}
                disabled={aiRunning}
                onChange={(e) =>
                  setDraftAi((p) => ({ ...p, customInstructions: e.target.value }))
                }
                placeholder="Mis. Pertahankan validasi input Current, ambil struktur API baru dari Incoming"
              />
            </label>

            <div className="dryrun-box">
              <div className="dryrun-main">
                <span>Target konflik Pending</span>
                <div className="segmented" role="radiogroup" aria-label="Cakupan AI Resolve">
                  <button
                    type="button"
                    className={aiScope === 'active' ? 'active' : ''}
                    disabled={aiRunning || !activeFile}
                    onClick={() => setAiScope('active')}
                  >
                    File aktif ({pendingCounts.activePending})
                  </button>
                  <button
                    type="button"
                    className={aiScope === 'all' ? 'active' : ''}
                    disabled={aiRunning}
                    onClick={() => setAiScope('all')}
                  >
                    Semua ({pendingCounts.totalPending})
                  </button>
                </div>
              </div>
              {aiRunning && aiProgress && (
                <div className="dryrun-breakdown">
                  Memproses blok {aiProgress.done}/{aiProgress.total}
                  {aiProgress.currentFile ? ` · ${aiProgress.currentFile}` : ''}…
                </div>
              )}
            </div>
          </div>

          <div className="dialog-footer">
            {aiRunning ? (
              <button type="button" className="btn btn-danger active" onClick={onCancelAiResolve}>
                Hentikan Proses
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ marginRight: 'auto' }}
                  onClick={() => onSaveAiConfig(draftAi)}
                >
                  Simpan Konfigurasi
                </button>
                <button type="button" className="btn" onClick={handleClose}>
                  Batal
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!aiReady || aiTargetCount === 0}
                  onClick={() => {
                    onSaveAiConfig(draftAi);
                    onRunAiResolve(aiScope, draftAi);
                  }}
                >
                  Resolve {aiTargetCount} Konflik dengan AI
                </button>
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
