import { computeDiffSegments, isFileResolved, splitLinesWithMeta } from './diffEngine';
import type {
  DiffSettings,
  FileContent,
  FileDiffItem,
  FileResolutionState,
  FileStatus,
  TreeNode,
  TreeStats,
} from '../types/diff';

export const DEFAULT_IGNORE_PATTERNS = [
  '.git',
  'node_modules',
  '.DS_Store',
  'Thumbs.db',
  'dist',
  '.next',
  '.nuxt',
  'coverage',
  '.cache',
];

/**
 * Check if a normalized relative path matches any configured ignore pattern.
 * Supports exact folder/file segment names (e.g., "node_modules", ".git") and wildcard globs (e.g., "*.log").
 */
export function shouldIgnorePath(relativePath: string, patterns: string[]): boolean {
  if (!patterns.length) return false;
  const cleanPath = relativePath.replace(/^\/+/, '');
  const segments = cleanPath.split('/');

  for (const rawPattern of patterns) {
    const pattern = rawPattern.trim();
    if (!pattern) continue;

    if (pattern.includes('*')) {
      const regex = new RegExp(
        '^' +
          pattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*') +
          '$',
        'i'
      );
      if (regex.test(cleanPath) || segments.some((s) => regex.test(s))) {
        return true;
      }
    } else {
      const cleanPat = pattern.replace(/^\/+|\/+$/g, '');
      if (
        cleanPath === cleanPat ||
        cleanPath.startsWith(cleanPat + '/') ||
        segments.includes(cleanPat)
      ) {
        return true;
      }
    }
  }
  return false;
}

function bytesEqual(a?: Uint8Array, b?: Uint8Array): boolean {
  if (!a || !b) return false;
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Compare two recursive folder maps (Current vs Incoming) and produce sorted FileDiffItems.
 */
export function compareFolders(
  currentFiles: Map<string, FileContent>,
  incomingFiles: Map<string, FileContent>,
  settings: DiffSettings
): FileDiffItem[] {
  const allPaths = new Set<string>();

  for (const path of currentFiles.keys()) {
    if (!shouldIgnorePath(path, settings.ignorePatterns)) {
      allPaths.add(path);
    }
  }
  for (const path of incomingFiles.keys()) {
    if (!shouldIgnorePath(path, settings.ignorePatterns)) {
      allPaths.add(path);
    }
  }

  const sortedPaths = Array.from(allPaths).sort((a, b) => a.localeCompare(b));
  const results: FileDiffItem[] = [];

  for (const path of sortedPaths) {
    const current = currentFiles.get(path);
    const incoming = incomingFiles.get(path);
    const name = path.split('/').pop() ?? path;

    if (current && !incoming) {
      const isBinary = current.isBinary;
      const meta = isBinary
        ? { lines: [], hasTrailingNewline: false }
        : splitLinesWithMeta(current.text ?? '');

      results.push({
        path,
        name,
        status: 'removed',
        isBinary,
        current,
        segments: [],
        hunkCount: 0,
        addedLines: 0,
        removedLines: meta.lines.length,
        hasTrailingNewlineCurrent: meta.hasTrailingNewline,
        hasTrailingNewlineIncoming: false,
      });
      continue;
    }

    if (!current && incoming) {
      const isBinary = incoming.isBinary;
      const meta = isBinary
        ? { lines: [], hasTrailingNewline: false }
        : splitLinesWithMeta(incoming.text ?? '');

      results.push({
        path,
        name,
        status: 'added',
        isBinary,
        incoming,
        segments: [],
        hunkCount: 0,
        addedLines: meta.lines.length,
        removedLines: 0,
        hasTrailingNewlineCurrent: false,
        hasTrailingNewlineIncoming: meta.hasTrailingNewline,
      });
      continue;
    }

    if (current && incoming) {
      const isBinary = current.isBinary || incoming.isBinary;
      if (isBinary) {
        const same =
          current.isBinary === incoming.isBinary &&
          bytesEqual(current.bytes, incoming.bytes);
        results.push({
          path,
          name,
          status: same ? 'unchanged' : 'modified',
          isBinary: true,
          current,
          incoming,
          segments: [],
          hunkCount: same ? 0 : 1,
          addedLines: 0,
          removedLines: 0,
          hasTrailingNewlineCurrent: false,
          hasTrailingNewlineIncoming: false,
        });
        continue;
      }

      const curText = current.text ?? '';
      const incText = incoming.text ?? '';
      const curMeta = splitLinesWithMeta(curText);
      const incMeta = splitLinesWithMeta(incText);

      const diff = computeDiffSegments(curText, incText, settings.ignoreWhitespace);
      const status: FileStatus = diff.hunkCount === 0 ? 'unchanged' : 'modified';

      results.push({
        path,
        name,
        status,
        isBinary: false,
        current,
        incoming,
        segments: diff.segments,
        hunkCount: diff.hunkCount,
        addedLines: diff.addedLines,
        removedLines: diff.removedLines,
        hasTrailingNewlineCurrent: curMeta.hasTrailingNewline,
        hasTrailingNewlineIncoming: incMeta.hasTrailingNewline,
      });
    }
  }

  return results;
}

/**
 * Compare two individual files directly (even if their filenames differ) for File-to-File mode.
 */
export function compareSingleFiles(
  currentFile: { name: string; content: FileContent },
  incomingFile: { name: string; content: FileContent },
  settings: DiffSettings
): FileDiffItem {
  const path = currentFile.name;
  const name = currentFile.name;
  const current = currentFile.content;
  const incoming = incomingFile.content;
  const isBinary = current.isBinary || incoming.isBinary;

  if (isBinary) {
    const same =
      current.isBinary === incoming.isBinary && bytesEqual(current.bytes, incoming.bytes);
    return {
      path,
      name,
      status: same ? 'unchanged' : 'modified',
      isBinary: true,
      current,
      incoming,
      segments: [],
      hunkCount: same ? 0 : 1,
      addedLines: 0,
      removedLines: 0,
      hasTrailingNewlineCurrent: false,
      hasTrailingNewlineIncoming: false,
    };
  }

  const curText = current.text ?? '';
  const incText = incoming.text ?? '';
  const curMeta = splitLinesWithMeta(curText);
  const incMeta = splitLinesWithMeta(incText);
  const diff = computeDiffSegments(curText, incText, settings.ignoreWhitespace);
  const status: FileStatus = diff.hunkCount === 0 ? 'unchanged' : 'modified';

  return {
    path,
    name,
    status,
    isBinary: false,
    current,
    incoming,
    segments: diff.segments,
    hunkCount: diff.hunkCount,
    addedLines: diff.addedLines,
    removedLines: diff.removedLines,
    hasTrailingNewlineCurrent: curMeta.hasTrailingNewline,
    hasTrailingNewlineIncoming: incMeta.hasTrailingNewline,
  };
}

function emptyStats(): TreeStats {
  return {
    modified: 0,
    added: 0,
    removed: 0,
    unchanged: 0,
    totalChanged: 0,
    resolved: 0,
  };
}

/**
 * Build a hierarchical folder tree from flat FileDiffItems with child status counts rolled up.
 */
export function buildFolderTree(
  files: FileDiffItem[],
  resolutions: Record<string, FileResolutionState>
): TreeNode[] {
  const rootChildren: TreeNode[] = [];
  const folderMap = new Map<string, TreeNode>();

  const getOrCreateFolder = (folderPath: string, name: string, parentList: TreeNode[]): TreeNode => {
    const existing = folderMap.get(folderPath);
    if (existing) return existing;

    const node: TreeNode = {
      id: `folder:${folderPath}`,
      name,
      path: folderPath,
      type: 'folder',
      children: [],
      stats: emptyStats(),
    };
    folderMap.set(folderPath, node);
    parentList.push(node);
    return node;
  };

  for (const file of files) {
    const parts = file.path.split('/');
    let currentList = rootChildren;
    let accPath = '';
    const ancestorFolders: TreeNode[] = [];

    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i];
      accPath = accPath ? `${accPath}/${seg}` : seg;
      const folderNode = getOrCreateFolder(accPath, seg, currentList);
      ancestorFolders.push(folderNode);
      currentList = folderNode.children!;
    }

    const resolved = isFileResolved(file, resolutions[file.path]);
    const fileStats = emptyStats();
    fileStats[file.status] = 1;
    if (file.status !== 'unchanged') {
      fileStats.totalChanged = 1;
      if (resolved) fileStats.resolved = 1;
    }

    const fileNode: TreeNode = {
      id: `file:${file.path}`,
      name: file.name,
      path: file.path,
      type: 'file',
      status: file.status,
      file,
      stats: fileStats,
    };
    currentList.push(fileNode);

    for (const folder of ancestorFolders) {
      folder.stats[file.status] += 1;
      if (file.status !== 'unchanged') {
        folder.stats.totalChanged += 1;
        if (resolved) folder.stats.resolved += 1;
      }
    }
  }

  // Sort recursively: folders first (alphabetical), then files (alphabetical)
  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.children) sortNodes(node.children);
    }
  };
  sortNodes(rootChildren);

  return rootChildren;
}

/**
 * Filter tree nodes by status filter, unchanged visibility, and search query.
 */
export function filterTreeNodes(
  nodes: TreeNode[],
  options: {
    filter: 'all' | 'changed' | 'unresolved' | 'resolved';
    showUnchanged: boolean;
    searchQuery: string;
    resolutions: Record<string, FileResolutionState>;
  }
): TreeNode[] {
  const q = options.searchQuery.trim().toLowerCase();

  const visit = (list: TreeNode[]): TreeNode[] => {
    const out: TreeNode[] = [];
    for (const node of list) {
      if (node.type === 'folder') {
        const filteredChildren = visit(node.children ?? []);
        if (filteredChildren.length > 0) {
          out.push({ ...node, children: filteredChildren });
        }
      } else if (node.file) {
        const file = node.file;
        if (!options.showUnchanged && file.status === 'unchanged') continue;
        if (options.filter === 'changed' && file.status === 'unchanged') continue;
        const resolved = isFileResolved(file, options.resolutions[file.path]);
        if (options.filter === 'unresolved' && (file.status === 'unchanged' || resolved)) continue;
        if (options.filter === 'resolved' && (file.status === 'unchanged' || !resolved)) continue;
        if (q && !file.path.toLowerCase().includes(q)) continue;
        out.push(node);
      }
    }
    return out;
  };

  return visit(nodes);
}

/**
 * Collect all folder paths recursively from a tree (for collapse/expand all actions).
 */
export function collectFolderPaths(nodes: TreeNode[]): string[] {
  const paths: string[] = [];
  const walk = (list: TreeNode[]) => {
    for (const node of list) {
      if (node.type === 'folder') {
        paths.push(node.path);
        if (node.children) walk(node.children);
      }
    }
  };
  walk(nodes);
  return paths;
}
