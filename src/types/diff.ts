export type FileStatus = 'modified' | 'added' | 'removed' | 'unchanged';

export interface FileContent {
  isBinary: boolean;
  text?: string;
  bytes?: Uint8Array;
  size: number;
  lastModified?: number;
}

export type HunkChoiceType =
  | 'unresolved'
  | 'current'
  | 'incoming'
  | 'both-current-first'
  | 'both-incoming-first'
  | 'custom';

export interface HunkChoice {
  choice: HunkChoiceType;
  customText?: string;
  reason?: string;
  source?: 'manual' | 'smart' | 'ai';
}

export type SmartPreset = 'safe' | 'prefer-incoming' | 'additive-only';

export interface SmartResolveOptions {
  preset: SmartPreset;
  copyNewIncomingFiles: boolean;
  keepCurrentOnlyFiles: boolean;
  overwriteExisting: boolean;
}

export type AiProviderPreset = 'ollama' | 'openai' | 'gemini' | 'custom';

export interface AiConfig {
  provider: AiProviderPreset;
  baseUrl: string;
  apiKey: string;
  model: string;
  customInstructions: string;
}

export interface EqualSegment {
  type: 'equal';
  lines: string[];
  currentStartLine: number;
  incomingStartLine: number;
}

export interface ChangeSegment {
  type: 'change';
  id: string;
  hunkIndex: number;
  currentLines: string[];
  incomingLines: string[];
  currentStartLine: number;
  incomingStartLine: number;
}

export type DiffSegment = EqualSegment | ChangeSegment;

export interface WordToken {
  text: string;
  kind: 'equal' | 'added' | 'removed';
}

export interface FileDiffItem {
  path: string;
  name: string;
  status: FileStatus;
  isBinary: boolean;
  current?: FileContent;
  incoming?: FileContent;
  segments: DiffSegment[];
  hunkCount: number;
  addedLines: number;
  removedLines: number;
  hasTrailingNewlineCurrent: boolean;
  hasTrailingNewlineIncoming: boolean;
}

export type SingleFileAction = 'pending' | 'current' | 'incoming' | 'delete' | 'skip';

export interface FileResolutionState {
  hunkChoices: Record<string, HunkChoice>;
  fileAction?: SingleFileAction;
  manualOverrideText?: string;
}

export interface TreeStats {
  modified: number;
  added: number;
  removed: number;
  unchanged: number;
  totalChanged: number;
  resolved: number;
}

export interface TreeNode {
  id: string;
  name: string;
  path: string;
  type: 'folder' | 'file';
  status?: FileStatus;
  file?: FileDiffItem;
  children?: TreeNode[];
  stats: TreeStats;
}

export type CompareMode = 'folder' | 'file' | 'text';

export type FolderMode = 'electron' | 'fsa' | 'input' | 'demo';

export interface FolderSource {
  name: string;
  kind?: CompareMode;
  mode: FolderMode;
  rootPath?: string;
  filePath?: string;
  dirHandle?: FileSystemDirectoryHandle;
  fileHandle?: FileSystemFileHandle;
  files: Map<string, FileContent>;
  writable: boolean;
}

export interface DiffSettings {
  ignorePatterns: string[];
  ignoreWhitespace: boolean;
  showUnchangedFiles: boolean;
  contextLines: number;
}

export interface PlannedWriteOp {
  path: string;
  action: 'write' | 'create' | 'delete';
  isBinary: boolean;
  text?: string;
  bytes?: Uint8Array;
  reason: string;
}

export type ViewMode = 'split' | 'unified' | 'structured' | 'result';
export type TreeFilter = 'all' | 'changed' | 'unresolved' | 'resolved';

export interface ElectronFSBridge {
  pickDirectory: (title?: string) => Promise<{
    name: string;
    rootPath: string;
    files: Array<{
      path: string;
      isBinary: boolean;
      text?: string;
      base64?: string;
      size: number;
      lastModified?: number;
    }>;
  } | null>;
  pickFile: (title?: string) => Promise<{
    name: string;
    filePath: string;
    isBinary: boolean;
    text?: string;
    base64?: string;
    size: number;
    lastModified?: number;
  } | null>;
  applyOperations: (
    rootPath: string,
    operations: Array<{
      path: string;
      action: 'write' | 'create' | 'delete';
      isBinary: boolean;
      text?: string;
      base64?: string;
    }>
  ) => Promise<{ written: number; deleted: number }>;
  writeSingleFile: (
    filePath: string,
    payload: { isBinary: boolean; text?: string; base64?: string }
  ) => Promise<{ written: number }>;
  isElectron: boolean;
}

declare global {
  interface Window {
    electronFS?: ElectronFSBridge;
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
    }) => Promise<FileSystemDirectoryHandle>;
    showOpenFilePicker?: (options?: {
      id?: string;
      multiple?: boolean;
    }) => Promise<FileSystemFileHandle[]>;
  }
}
