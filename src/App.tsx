import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AutoResolveDialog, type AutoResolveTab } from './components/AutoResolveDialog';
import { DiffWorkspace } from './components/DiffWorkspace';
import { EmptyState } from './components/EmptyState';
import { HelpGuideDialog } from './components/HelpGuideDialog';
import { InstallGuideDialog } from './components/InstallGuideDialog';
import { ResetConfirmDialog } from './components/ResetConfirmDialog';
import { SaveConfirmDialog } from './components/SaveConfirmDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { SidebarTree } from './components/SidebarTree';
import { TextScratchpad } from './components/TextScratchpad';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import {
  isAiConfigReady,
  loadAiConfig,
  resolveHunkWithAi,
  saveAiConfig,
} from './engine/aiResolver';
import { createDemoSingleFiles, createDemoWorkspaces } from './engine/demoWorkspace';
import { buildMergedText, isFileResolved } from './engine/diffEngine';
import {
  applyOperationsToLocalFolder,
  downloadSingleMergedFile,
  exportMergedFolderAsZip,
  planFolderOperations,
} from './engine/exporter';
import {
  buildFolderTree,
  compareFolders,
  compareSingleFiles,
  DEFAULT_IGNORE_PATTERNS,
  filterTreeNodes,
} from './engine/folderTree';
import {
  isElectronEnvironment,
  isFileSystemAccessSupported,
  isSingleFilePickerSupported,
  pickFolderElectron,
  pickFolderFSA,
  pickSingleFileElectron,
  pickSingleFileFSA,
  readDroppedSource,
  readFolderFromInputFiles,
  readSingleFileFromInput,
} from './engine/fsAdapter';
import { runSmartAutoResolve } from './engine/smartResolver';
import { beautifyJsonText } from './engine/structuredDiff';
import { useColorScheme } from './hooks/useColorScheme';
import { usePwaInstall } from './hooks/usePwaInstall';
import { useToast } from './hooks/useToast';
import type {
  AiConfig,
  ChangeSegment,
  CompareMode,
  DiffSettings,
  FileDiffItem,
  FileResolutionState,
  FolderSource,
  HunkChoice,
  HunkChoiceType,
  SingleFileAction,
  SmartResolveOptions,
  TreeFilter,
  TreeStats,
  ViewMode,
} from './types/diff';

export function App() {
  const { resolvedScheme, toggleScheme } = useColorScheme();
  const { canPromptInstall, isInstalled, promptInstall } = usePwaInstall();
  const { toasts, liveAnnouncement, pushToast, dismissToast } = useToast();

  const [compareMode, setCompareMode] = useState<CompareMode>('folder');
  const [currentFolder, setCurrentFolder] = useState<FolderSource | null>(null);
  const [incomingFolder, setIncomingFolder] = useState<FolderSource | null>(null);
  const [draftIncomingText, setDraftIncomingText] = useState('');
  const [draftCurrentText, setDraftCurrentText] = useState('');
  const [resolutions, setResolutions] = useState<Record<string, FileResolutionState>>({});
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [treeFilter, setTreeFilter] = useState<TreeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [settings, setSettings] = useState<DiffSettings>({
    ignorePatterns: DEFAULT_IGNORE_PATTERNS,
    ignoreWhitespace: false,
    showUnchangedFiles: true,
    contextLines: 3,
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [installDialogOpen, setInstallDialogOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [autoResolveOpen, setAutoResolveOpen] = useState(false);
  const [autoResolveTab, setAutoResolveTab] = useState<AutoResolveTab>('smart');
  const [isSaving, setIsSaving] = useState(false);

  // Smart & AI auto-resolve state
  const [lastAutoSnapshot, setLastAutoSnapshot] = useState<Record<
    string,
    FileResolutionState
  > | null>(null);
  const [aiConfig, setAiConfig] = useState<AiConfig>(() => loadAiConfig());
  const [aiRunning, setAiRunning] = useState(false);
  const [aiProgress, setAiProgress] = useState<{
    done: number;
    total: number;
    currentFile?: string;
  } | null>(null);
  const [aiBusyHunkKey, setAiBusyHunkKey] = useState<string | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Global '?' shortcut to open the user guide when not typing in an input/textarea
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setHelpOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Hidden fallback `<input>` refs for Safari/Firefox (folder + single file)
  const currentDirInputRef = useRef<HTMLInputElement>(null);
  const incomingDirInputRef = useRef<HTMLInputElement>(null);
  const currentFileInputRef = useRef<HTMLInputElement>(null);
  const incomingFileInputRef = useRef<HTMLInputElement>(null);

  const hasSession = Boolean(currentFolder && incomingFolder);

  // Compute diff list (recursive folder diff OR direct single-file / pasted text diff)
  const diffFiles = useMemo(() => {
    if (!currentFolder || !incomingFolder) return [];
    if (compareMode === 'file' || compareMode === 'text') {
      const curEntry = currentFolder.files.entries().next().value;
      const incEntry = incomingFolder.files.entries().next().value;
      if (!curEntry || !incEntry) return [];
      return [
        compareSingleFiles(
          { name: curEntry[0], content: curEntry[1] },
          { name: incEntry[0], content: incEntry[1] },
          settings
        ),
      ];
    }
    return compareFolders(currentFolder.files, incomingFolder.files, settings);
  }, [compareMode, currentFolder, incomingFolder, settings]);

  // Compute hierarchical folder tree & summary counts
  const fullTree = useMemo(
    () => buildFolderTree(diffFiles, resolutions),
    [diffFiles, resolutions]
  );

  const summaryStats = useMemo<TreeStats>(() => {
    const stats: TreeStats = {
      modified: 0,
      added: 0,
      removed: 0,
      unchanged: 0,
      totalChanged: 0,
      resolved: 0,
    };
    for (const f of diffFiles) {
      stats[f.status] += 1;
      if (f.status !== 'unchanged') {
        stats.totalChanged += 1;
        if (isFileResolved(f, resolutions[f.path])) {
          stats.resolved += 1;
        }
      }
    }
    return stats;
  }, [diffFiles, resolutions]);

  const visibleTree = useMemo(
    () =>
      filterTreeNodes(fullTree, {
        filter: treeFilter,
        showUnchanged: settings.showUnchangedFiles,
        searchQuery,
        resolutions,
      }),
    [fullTree, treeFilter, settings.showUnchangedFiles, searchQuery, resolutions]
  );

  const activeFile = useMemo(() => {
    if (!diffFiles.length) return null;
    if (compareMode === 'file' || compareMode === 'text') return diffFiles[0];
    if (selectedPath) {
      const match = diffFiles.find((f) => f.path === selectedPath);
      if (match) return match;
    }
    return diffFiles.find((f) => f.status !== 'unchanged') ?? diffFiles[0];
  }, [compareMode, diffFiles, selectedPath]);

  const plannedOps = useMemo(
    () => planFolderOperations(diffFiles, resolutions),
    [diffFiles, resolutions]
  );

  const setSourceForSlot = useCallback(
    (slot: 'current' | 'incoming', source: FolderSource) => {
      const nextMode: CompareMode = source.kind === 'file' ? 'file' : 'folder';
      if (nextMode !== compareMode) {
        setCompareMode(nextMode);
        // Clear the opposite slot if its kind doesn't match the new mode
        if (slot === 'current') {
          setIncomingFolder((prev) => (prev?.kind === nextMode ? prev : null));
        } else {
          setCurrentFolder((prev) => (prev?.kind === nextMode ? prev : null));
        }
      }

      if (slot === 'current') {
        setCurrentFolder(source);
      } else {
        setIncomingFolder(source);
      }
      setResolutions({});
      setLastAutoSnapshot(null);
      setSelectedPath(null);
      const label = slot === 'current' ? 'Current' : 'Incoming';
      pushToast(
        nextMode === 'file'
          ? `File ${label} "${source.name}" dimuat.`
          : `Folder ${label} "${source.name}" dimuat (${source.files.size} file).`,
        'success'
      );
    },
    [compareMode, pushToast]
  );

  const handleCompareModeChange = useCallback(
    (nextMode: CompareMode) => {
      if (nextMode === compareMode) return;
      setCompareMode(nextMode);
      setCurrentFolder(null);
      setIncomingFolder(null);
      setResolutions({});
      setLastAutoSnapshot(null);
      setSelectedPath(null);
      setTreeFilter('all');
      setSearchQuery('');
      setViewMode('split');
    },
    [compareMode]
  );

  const handlePickSource = useCallback(
    async (slot: 'current' | 'incoming') => {
      try {
        if (compareMode === 'file') {
          if (isElectronEnvironment()) {
            const picked = await pickSingleFileElectron(
              slot === 'current' ? 'Pilih File Current (Right)' : 'Pilih File Incoming (Left)'
            );
            if (picked) setSourceForSlot(slot, picked);
            return;
          }
          if (isSingleFilePickerSupported()) {
            const picked = await pickSingleFileFSA(slot);
            if (picked) setSourceForSlot(slot, picked);
            return;
          }
          if (slot === 'current') currentFileInputRef.current?.click();
          else incomingFileInputRef.current?.click();
          return;
        }

        // Folder mode
        if (isElectronEnvironment()) {
          const picked = await pickFolderElectron(
            slot === 'current'
              ? 'Pilih Folder Current (Right)'
              : 'Pilih Folder Incoming (Left)'
          );
          if (picked) setSourceForSlot(slot, picked);
          return;
        }

        if (isFileSystemAccessSupported()) {
          const picked = await pickFolderFSA(slot, settings.ignorePatterns);
          if (picked) setSourceForSlot(slot, picked);
          return;
        }

        if (slot === 'current') currentDirInputRef.current?.click();
        else incomingDirInputRef.current?.click();
      } catch (err) {
        pushToast(
          `Gagal membaca ${compareMode === 'file' ? 'file' : 'folder'}: ${
            err instanceof Error ? err.message : String(err)
          }`,
          'error'
        );
      }
    },
    [compareMode, settings.ignorePatterns, setSourceForSlot, pushToast]
  );

  const handleDirInputFallback = async (
    slot: 'current' | 'incoming',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    try {
      const source = await readFolderFromInputFiles(list, settings.ignorePatterns);
      if (source) setSourceForSlot(slot, { ...source, kind: 'folder' });
    } catch (err) {
      pushToast(
        `Gagal memuat folder: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleFileInputFallback = async (
    slot: 'current' | 'incoming',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const source = await readSingleFileFromInput(file);
      setSourceForSlot(slot, source);
    } catch (err) {
      pushToast(
        `Gagal memuat file: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleDropSource = async (slot: 'current' | 'incoming', dt: DataTransfer) => {
    try {
      const source = await readDroppedSource(dt, settings.ignorePatterns);
      if (!source) {
        pushToast('Tidak ada file atau folder valid yang terdeteksi.', 'warning');
        return;
      }
      setSourceForSlot(slot, source);
    } catch (err) {
      pushToast(
        `Gagal membaca drop: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    }
  };

  const handleSwapFolders = () => {
    setCurrentFolder(incomingFolder);
    setIncomingFolder(currentFolder);
    setResolutions({});
    setLastAutoSnapshot(null);
    setSelectedPath(null);
    pushToast(
      `Posisi ${compareMode === 'file' ? 'file' : 'folder'} Incoming dan Current ditukar.`,
      'info'
    );
  };

  const executeResetSession = useCallback(() => {
    setCurrentFolder(null);
    setIncomingFolder(null);
    setDraftIncomingText('');
    setDraftCurrentText('');
    setResolutions({});
    setLastAutoSnapshot(null);
    setSelectedPath(null);
    setTreeFilter('all');
    setSearchQuery('');
    setViewMode('split');
    setResetDialogOpen(false);
    pushToast('Sesi direset. Silakan pilih sumber baru untuk dibandingkan.', 'info');
  }, [pushToast]);

  const handleComparePastedText = useCallback(() => {
    const curText = draftCurrentText;
    const incText = draftIncomingText;
    const curBytes = new TextEncoder().encode(curText).byteLength;
    const incBytes = new TextEncoder().encode(incText).byteLength;

    setCurrentFolder({
      name: 'Current Text',
      kind: 'text',
      mode: 'demo',
      files: new Map([['pasted.txt', { isBinary: false, text: curText, size: curBytes }]]),
      writable: false,
    });
    setIncomingFolder({
      name: 'Incoming Text',
      kind: 'text',
      mode: 'demo',
      files: new Map([['pasted.txt', { isBinary: false, text: incText, size: incBytes }]]),
      writable: false,
    });
    setResolutions({});
    setLastAutoSnapshot(null);
    setSelectedPath('pasted.txt');
  }, [draftCurrentText, draftIncomingText]);

  const handleLoadTextSample = useCallback((kind: 'json' | 'csv') => {
    if (kind === 'json') {
      setDraftIncomingText(`{
  "service": "payment-api",
  "version": "2.1.0",
  "timeoutMs": 5000,
  "features": {
    "retry": true,
    "webhookV2": true
  },
  "database": {
    "poolMax": 25,
    "ssl": true
  }
}
`);
      setDraftCurrentText(`{
  "database": {
    "ssl": true,
    "poolMax": 10
  },
  "service": "payment-api",
  "version": "2.0.0",
  "timeoutMs": 5000,
  "features": {
    "retry": true,
    "legacyMode": false
  }
}
`);
    } else {
      setDraftIncomingText(`sku,product,price,stock
KB-01,Mechanical Keyboard,850000,14
MS-02,Wireless Mouse,320000,28
MN-03,27in Monitor,3450000,6
HD-04,USB-C Hub,240000,40
`);
      setDraftCurrentText(`sku,product,price,stock
KB-01,Mechanical Keyboard,800000,14
MS-02,Wireless Mouse,320000,31
MN-03,27in Monitor,3450000,6
LP-05,Laptop Stand,190000,12
`);
    }
  }, []);

  const handleBeautifyJson = useCallback(() => {
    const hasIncoming = draftIncomingText.trim().length > 0;
    const hasCurrent = draftCurrentText.trim().length > 0;
    if (!hasIncoming && !hasCurrent) return;

    const incRes = hasIncoming ? beautifyJsonText(draftIncomingText) : null;
    const curRes = hasCurrent ? beautifyJsonText(draftCurrentText) : null;

    if (incRes?.ok) setDraftIncomingText(incRes.formatted);
    if (curRes?.ok) setDraftCurrentText(curRes.formatted);

    const incFailed = incRes !== null && !incRes.ok;
    const curFailed = curRes !== null && !curRes.ok;

    if (incFailed && curFailed) {
      pushToast('Format JSON tidak valid di Incoming dan Current.', 'error');
      return;
    }

    if (incFailed) {
      pushToast(
        curRes?.changed
          ? `Current dirapikan, tetapi JSON Incoming tidak valid: ${incRes.error}`
          : `JSON Incoming tidak valid: ${incRes.error}`,
        'error'
      );
      return;
    }

    if (curFailed) {
      pushToast(
        incRes?.changed
          ? `Incoming dirapikan, tetapi JSON Current tidak valid: ${curRes.error}`
          : `JSON Current tidak valid: ${curRes.error}`,
        'error'
      );
      return;
    }

    if (incRes?.changed || curRes?.changed) {
      pushToast('JSON berhasil dirapikan.', 'success');
    } else {
      pushToast('Format JSON sudah rapi.', 'info');
    }
  }, [draftIncomingText, draftCurrentText, pushToast]);

  const handleCopyMergedText = useCallback(async () => {
    if (!activeFile) return;
    const text = buildMergedText(activeFile, resolutions[activeFile.path]);
    try {
      await navigator.clipboard.writeText(text);
      pushToast('Hasil merge disalin ke clipboard.', 'success');
    } catch {
      pushToast('Gagal menyalin ke clipboard browser.', 'error');
    }
  }, [activeFile, resolutions, pushToast]);

  const handleRequestResetSession = useCallback(() => {
    if (plannedOps.length > 0) {
      setResetDialogOpen(true);
    } else {
      executeResetSession();
    }
  }, [plannedOps.length, executeResetSession]);

  const handleLoadDemo = () => {
    if (compareMode === 'file') {
      const demo = createDemoSingleFiles();
      setCurrentFolder(demo.current);
      setIncomingFolder(demo.incoming);
      setResolutions({});
      setSelectedPath(demo.current.name);
      pushToast('Contoh file-to-file dimuat.', 'info');
      return;
    }

    const demo = createDemoWorkspaces();
    setCurrentFolder(demo.current);
    setIncomingFolder(demo.incoming);
    setResolutions({});
    setSelectedPath('src/services/pricing.ts');
    pushToast('Contoh proyek multi-folder dimuat.', 'info');
  };

  const handleChooseHunk = useCallback(
    (path: string, hunkId: string, choice: HunkChoice) => {
      setResolutions((prev) => {
        const existing = prev[path] ?? { hunkChoices: {} };
        return {
          ...prev,
          [path]: {
            ...existing,
            manualOverrideText: undefined,
            hunkChoices: {
              ...existing.hunkChoices,
              [hunkId]: choice,
            },
          },
        };
      });
    },
    []
  );

  const handleChooseAllHunks = useCallback(
    (path: string, choice: Exclude<HunkChoiceType, 'custom'>) => {
      const target = diffFiles.find((f) => f.path === path);
      if (!target) return;
      const nextHunks: Record<string, HunkChoice> = {};
      for (const seg of target.segments) {
        if (seg.type === 'change') {
          nextHunks[seg.id] = { choice };
        }
      }
      setResolutions((prev) => ({
        ...prev,
        [path]: {
          ...(prev[path] ?? { hunkChoices: {} }),
          manualOverrideText: undefined,
          hunkChoices: nextHunks,
        },
      }));
    },
    [diffFiles]
  );

  const handleSetSingleFileAction = useCallback((path: string, action: SingleFileAction) => {
    setResolutions((prev) => ({
      ...prev,
      [path]: {
        ...(prev[path] ?? { hunkChoices: {} }),
        fileAction: action,
      },
    }));
  }, []);

  const handleSetManualOverride = useCallback((path: string, text: string | undefined) => {
    setResolutions((prev) => ({
      ...prev,
      [path]: {
        ...(prev[path] ?? { hunkChoices: {} }),
        manualOverrideText: text,
      },
    }));
  }, []);

  const handleSaveAiConfig = useCallback(
    (next: AiConfig) => {
      setAiConfig(next);
      saveAiConfig(next);
      pushToast('Konfigurasi AI disimpan di browser lokal.', 'info');
    },
    [pushToast]
  );

  const handleRunSmartResolve = useCallback(
    (options: SmartResolveOptions) => {
      setLastAutoSnapshot(resolutions);
      const summary = runSmartAutoResolve(diffFiles, resolutions, options);
      setResolutions(summary.nextResolutions);
      pushToast(
        `Auto-Resolve selesai: ${summary.resolvedHunks} blok & ${summary.resolvedFiles} file diselesaikan · ${summary.remainingConflicts} konflik tersisa.`,
        'success',
        6500
      );
    },
    [diffFiles, resolutions, pushToast]
  );

  const handleUndoAutoResolve = useCallback(() => {
    if (!lastAutoSnapshot) return;
    setResolutions(lastAutoSnapshot);
    setLastAutoSnapshot(null);
    pushToast('Hasil Auto-Resolve terakhir dibatalkan.', 'info');
  }, [lastAutoSnapshot, pushToast]);

  const handleRunAiResolve = useCallback(
    async (scope: 'active' | 'all', config: AiConfig) => {
      const targets: Array<{ file: FileDiffItem; segment: ChangeSegment }> = [];
      const candidateFiles = scope === 'active' && activeFile ? [activeFile] : diffFiles;

      for (const f of candidateFiles) {
        if (f.status !== 'modified' || f.isBinary) continue;
        const res = resolutions[f.path];
        if (res?.manualOverrideText !== undefined) continue;
        for (const seg of f.segments) {
          if (seg.type !== 'change') continue;
          const c = res?.hunkChoices[seg.id]?.choice;
          if (!c || c === 'unresolved') {
            targets.push({ file: f, segment: seg });
          }
        }
      }

      if (targets.length === 0) {
        pushToast('Tidak ada konflik Pending untuk diproses AI.', 'info');
        return;
      }

      const controller = new AbortController();
      aiAbortRef.current = controller;
      setLastAutoSnapshot(resolutions);
      setAiRunning(true);
      setAiProgress({ done: 0, total: targets.length, currentFile: targets[0].file.path });

      let succeeded = 0;
      let failed = 0;

      try {
        for (let i = 0; i < targets.length; i += 1) {
          if (controller.signal.aborted) break;
          const { file, segment } = targets[i];
          setAiProgress({ done: i, total: targets.length, currentFile: file.path });

          try {
            const choice = await resolveHunkWithAi(file, segment, config, controller.signal);
            setResolutions((prev) => {
              const existing = prev[file.path] ?? { hunkChoices: {} };
              return {
                ...prev,
                [file.path]: {
                  ...existing,
                  manualOverrideText: undefined,
                  hunkChoices: {
                    ...existing.hunkChoices,
                    [segment.id]: choice,
                  },
                },
              };
            });
            succeeded += 1;
          } catch (err) {
            if (controller.signal.aborted) break;
            failed += 1;
            if (failed === 1) {
              pushToast(
                `AI gagal pada ${file.name}: ${err instanceof Error ? err.message : String(err)}`,
                'error',
                7000
              );
            }
          }
          setAiProgress({ done: i + 1, total: targets.length, currentFile: file.path });
        }

        if (controller.signal.aborted) {
          pushToast(`AI Resolve dihentikan (${succeeded} blok sempat diselesaikan).`, 'warning');
        } else if (succeeded > 0) {
          pushToast(
            `AI Resolve selesai: ${succeeded} blok diselesaikan${failed ? `, ${failed} gagal` : ''}.`,
            failed ? 'warning' : 'success',
            6500
          );
          setAutoResolveOpen(false);
        }
      } finally {
        setAiRunning(false);
        setAiProgress(null);
        aiAbortRef.current = null;
      }
    },
    [activeFile, diffFiles, resolutions, pushToast]
  );

  const handleCancelAiResolve = useCallback(() => {
    aiAbortRef.current?.abort();
  }, []);

  const handleResolveSingleHunkWithAi = useCallback(
    async (file: FileDiffItem, segment: ChangeSegment) => {
      if (!isAiConfigReady(aiConfig)) {
        setAutoResolveTab('ai');
        setAutoResolveOpen(true);
        pushToast('Atur endpoint Ollama atau API key terlebih dulu untuk AI Resolve.', 'info');
        return;
      }

      const key = `${file.path}::${segment.id}`;
      setAiBusyHunkKey(key);
      setLastAutoSnapshot(resolutions);
      try {
        const choice = await resolveHunkWithAi(file, segment, aiConfig);
        setResolutions((prev) => {
          const existing = prev[file.path] ?? { hunkChoices: {} };
          return {
            ...prev,
            [file.path]: {
              ...existing,
              manualOverrideText: undefined,
              hunkChoices: {
                ...existing.hunkChoices,
                [segment.id]: choice,
              },
            },
          };
        });
        pushToast(`AI menyelesaikan blok #${segment.hunkIndex + 1}: ${choice.reason ?? ''}`, 'success');
      } catch (err) {
        pushToast(
          `AI Resolve gagal: ${err instanceof Error ? err.message : String(err)}`,
          'error',
          7000
        );
      } finally {
        setAiBusyHunkKey(null);
      }
    },
    [aiConfig, resolutions, pushToast]
  );

  const handleConfirmDirectSave = async () => {
    if (!currentFolder || plannedOps.length === 0) return;
    setIsSaving(true);
    try {
      const result = await applyOperationsToLocalFolder(currentFolder, plannedOps);

      const updatedFiles = new Map(currentFolder.files);
      const appliedPaths = new Set<string>();
      for (const op of plannedOps) {
        appliedPaths.add(op.path);
        if (op.action === 'delete') {
          updatedFiles.delete(op.path);
        } else {
          updatedFiles.set(op.path, {
            isBinary: op.isBinary,
            text: op.text,
            bytes: op.bytes,
            size: op.isBinary
              ? op.bytes?.byteLength ?? 0
              : new TextEncoder().encode(op.text ?? '').byteLength,
            lastModified: Date.now(),
          });
        }
      }

      setCurrentFolder({ ...currentFolder, files: updatedFiles });
      setResolutions((prev) => {
        const next = { ...prev };
        for (const p of appliedPaths) delete next[p];
        return next;
      });
      setSaveDialogOpen(false);
      setLastAutoSnapshot(null);
      pushToast(
        compareMode === 'file'
          ? `Perubahan berhasil ditulis ke file "${currentFolder.name}".`
          : `Berhasil menerapkan ke disk: ${result.written} file ditulis, ${result.deleted} dihapus.`,
        'success'
      );
    } catch (err) {
      pushToast(
        `Gagal menyimpan: ${err instanceof Error ? err.message : String(err)}`,
        'error',
        7000
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportPrimary = async () => {
    if (!currentFolder) return;
    if ((compareMode === 'file' || compareMode === 'text') && activeFile) {
      downloadSingleMergedFile(activeFile, resolutions[activeFile.path]);
      pushToast(`File hasil merge "${activeFile.name}" diunduh.`, 'success');
      return;
    }

    try {
      const res = await exportMergedFolderAsZip(
        currentFolder.name,
        diffFiles,
        resolutions
      );
      pushToast(
        `Export ZIP selesai: ${res.filename} (${res.fileCount} file).`,
        'success'
      );
    } catch (err) {
      pushToast(
        `Gagal export ZIP: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    }
  };

  const handlePromptInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      pushToast('DiffForge sedang di-install sebagai aplikasi desktop!', 'success');
    } else if (outcome === 'unavailable') {
      setInstallDialogOpen(true);
    }
  };

  return (
    <div className="app-shell">
      <input
        ref={currentDirInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => handleDirInputFallback('current', e)}
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
      />
      <input
        ref={incomingDirInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => handleDirInputFallback('incoming', e)}
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
      />
      <input
        ref={currentFileInputRef}
        type="file"
        hidden
        onChange={(e) => handleFileInputFallback('current', e)}
      />
      <input
        ref={incomingFileInputRef}
        type="file"
        hidden
        onChange={(e) => handleFileInputFallback('incoming', e)}
      />

      <TopBar
        compareMode={compareMode}
        currentFolder={currentFolder}
        incomingFolder={incomingFolder}
        pendingOpsCount={plannedOps.length}
        hasSession={hasSession}
        canDirectSave={Boolean(currentFolder?.writable)}
        canUndoAuto={Boolean(lastAutoSnapshot)}
        canPromptInstall={canPromptInstall}
        isInstalled={isInstalled}
        resolvedScheme={resolvedScheme}
        onCompareModeChange={handleCompareModeChange}
        onPickCurrent={() => handlePickSource('current')}
        onPickIncoming={() => handlePickSource('incoming')}
        onSwapFolders={handleSwapFolders}
        onResetSession={handleRequestResetSession}
        onLoadDemo={handleLoadDemo}
        onOpenAutoResolve={() => {
          setAutoResolveTab('smart');
          setAutoResolveOpen(true);
        }}
        onUndoAutoResolve={handleUndoAutoResolve}
        onEditTextInput={() => {
          setCurrentFolder(null);
          setIncomingFolder(null);
        }}
        onCopyMergedText={handleCopyMergedText}
        onOpenSaveDialog={() => setSaveDialogOpen(true)}
        onExportPrimary={handleExportPrimary}
        onOpenInstallInfo={() => setInstallDialogOpen(true)}
        onPromptInstall={handlePromptInstall}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleScheme={toggleScheme}
      />

      {!hasSession ? (
        compareMode === 'text' ? (
          <TextScratchpad
            incomingText={draftIncomingText}
            currentText={draftCurrentText}
            onIncomingChange={setDraftIncomingText}
            onCurrentChange={setDraftCurrentText}
            onCompare={handleComparePastedText}
            onBeautifyJson={handleBeautifyJson}
            onSwap={() => {
              setDraftIncomingText(draftCurrentText);
              setDraftCurrentText(draftIncomingText);
            }}
            onClear={() => {
              setDraftIncomingText('');
              setDraftCurrentText('');
            }}
            onLoadSample={handleLoadTextSample}
          />
        ) : (
          <EmptyState
            compareMode={compareMode}
            currentFolder={currentFolder}
            incomingFolder={incomingFolder}
            onCompareModeChange={handleCompareModeChange}
            onPickCurrent={() => handlePickSource('current')}
            onPickIncoming={() => handlePickSource('incoming')}
            onDropSource={handleDropSource}
            onLoadDemo={handleLoadDemo}
          />
        )
      ) : (
        <div className="workspace-body">
          {compareMode === 'folder' && (
            <SidebarTree
              nodes={visibleTree}
              summary={summaryStats}
              selectedPath={activeFile?.path ?? null}
              filter={treeFilter}
              searchQuery={searchQuery}
              showUnchanged={settings.showUnchangedFiles}
              resolutions={resolutions}
              onSelectFile={setSelectedPath}
              onFilterChange={setTreeFilter}
              onSearchChange={setSearchQuery}
              onToggleShowUnchanged={() =>
                setSettings((prev) => ({
                  ...prev,
                  showUnchangedFiles: !prev.showUnchangedFiles,
                }))
              }
            />
          )}

          <DiffWorkspace
            compareMode={compareMode}
            file={activeFile}
            resolution={activeFile ? resolutions[activeFile.path] : undefined}
            viewMode={viewMode}
            contextLines={settings.contextLines}
            currentFolderName={currentFolder!.name}
            incomingFolderName={incomingFolder!.name}
            aiBusyHunkKey={aiBusyHunkKey}
            onViewModeChange={setViewMode}
            onChooseHunk={handleChooseHunk}
            onChooseAllHunks={handleChooseAllHunks}
            onSetSingleFileAction={handleSetSingleFileAction}
            onSetManualOverride={handleSetManualOverride}
            onResolveHunkWithAi={handleResolveSingleHunkWithAi}
          />
        </div>
      )}

      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onSave={setSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <SaveConfirmDialog
        open={saveDialogOpen}
        folderName={currentFolder?.name ?? ''}
        operations={plannedOps}
        isSaving={isSaving}
        onConfirm={handleConfirmDirectSave}
        onClose={() => setSaveDialogOpen(false)}
      />

      <InstallGuideDialog
        open={installDialogOpen}
        onClose={() => setInstallDialogOpen(false)}
      />

      <HelpGuideDialog open={helpOpen} onClose={() => setHelpOpen(false)} />

      <AutoResolveDialog
        open={autoResolveOpen}
        initialTab={autoResolveTab}
        files={diffFiles}
        activeFile={activeFile}
        resolutions={resolutions}
        aiConfig={aiConfig}
        aiRunning={aiRunning}
        aiProgress={aiProgress}
        onSaveAiConfig={handleSaveAiConfig}
        onRunSmartResolve={handleRunSmartResolve}
        onRunAiResolve={handleRunAiResolve}
        onCancelAiResolve={handleCancelAiResolve}
        onClose={() => setAutoResolveOpen(false)}
      />

      <ResetConfirmDialog
        open={resetDialogOpen}
        pendingOpsCount={plannedOps.length}
        onConfirm={executeResetSession}
        onClose={() => setResetDialogOpen(false)}
      />

      <ToastContainer
        toasts={toasts}
        liveAnnouncement={liveAnnouncement}
        onDismiss={dismissToast}
      />
    </div>
  );
}

export default App;
