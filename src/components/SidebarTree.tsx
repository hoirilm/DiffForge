import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  CopyMinus,
  CopyPlus,
  File,
  Folder,
  FolderOpen,
  Search,
} from 'lucide-react';
import { isFileResolved } from '../engine/diffEngine';
import { collectFolderPaths } from '../engine/folderTree';
import type { FileResolutionState, TreeFilter, TreeNode, TreeStats } from '../types/diff';

interface SidebarTreeProps {
  nodes: TreeNode[];
  summary: TreeStats;
  selectedPath: string | null;
  filter: TreeFilter;
  searchQuery: string;
  showUnchanged: boolean;
  resolutions: Record<string, FileResolutionState>;
  onSelectFile: (path: string) => void;
  onFilterChange: (f: TreeFilter) => void;
  onSearchChange: (q: string) => void;
  onToggleShowUnchanged: () => void;
}

const STATUS_LETTER: Record<string, string> = {
  modified: 'M',
  added: 'A',
  removed: 'D',
  unchanged: '',
};

export function SidebarTree({
  nodes,
  summary,
  selectedPath,
  filter,
  searchQuery,
  showUnchanged,
  resolutions,
  onSelectFile,
  onFilterChange,
  onSearchChange,
  onToggleShowUnchanged,
}: SidebarTreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (searchQuery.trim()) {
      setCollapsed(new Set());
    }
  }, [searchQuery]);

  const allFolderPaths = useMemo(() => collectFolderPaths(nodes), [nodes]);
  const hasFolders = allFolderPaths.length > 0;
  const allCollapsed = hasFolders && allFolderPaths.every((p) => collapsed.has(p));

  const toggleFolder = (path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleToggleAllFolders = () => {
    if (allCollapsed) {
      setCollapsed(new Set());
    } else {
      setCollapsed(new Set(allFolderPaths));
    }
  };

  const renderNodes = (list: TreeNode[], depth: number) =>
    list.map((node) => {
      if (node.type === 'folder') {
        const isClosed = collapsed.has(node.path);
        return (
          <div key={node.id}>
            <button
              type="button"
              className="tree-row"
              style={{ paddingLeft: `${10 + depth * 14}px` }}
              onClick={() => toggleFolder(node.path)}
              aria-expanded={!isClosed}
            >
              {isClosed ? (
                <ChevronRight size={13} className="tree-icon" />
              ) : (
                <ChevronDown size={13} className="tree-icon" />
              )}
              {isClosed ? (
                <Folder size={13} className="tree-icon" />
              ) : (
                <FolderOpen size={13} className="tree-icon" />
              )}
              <span className="tree-name" title={node.path}>
                {node.name}
              </span>
              {node.stats.totalChanged > 0 && (
                <span
                  className="tree-folder-count"
                  title={`${node.stats.resolved}/${node.stats.totalChanged} file selesai`}
                >
                  {node.stats.resolved}/{node.stats.totalChanged}
                </span>
              )}
            </button>
            {!isClosed && node.children && renderNodes(node.children, depth + 1)}
          </div>
        );
      }

      const file = node.file!;
      const resolved = isFileResolved(file, resolutions[file.path]);
      const isSelected = selectedPath === file.path;

      return (
        <button
          key={node.id}
          type="button"
          className={`tree-row ${isSelected ? 'selected' : ''} ${
            file.status === 'unchanged' ? 'unchanged' : ''
          }`}
          style={{ paddingLeft: `${26 + depth * 14}px` }}
          onClick={() => onSelectFile(file.path)}
          title={file.path}
        >
          <File size={13} className="tree-icon" />
          <span className="tree-name">{node.name}</span>
          {file.status !== 'unchanged' && resolved && (
            <Check size={12} className="resolved-icon" aria-label="Selesai" />
          )}
          {STATUS_LETTER[file.status] && (
            <span className={`status-letter ${file.status}`}>
              {STATUS_LETTER[file.status]}
            </span>
          )}
        </button>
      );
    });

  return (
    <aside className="sidebar" aria-label="Explorer folder diff">
      <div className="sidebar-header">
        <div className="sidebar-summary">
          <div className="summary-counts">
            <span className="mod" title="Modified">
              M {summary.modified}
            </span>
            <span className="add" title="Incoming only">
              A {summary.added}
            </span>
            <span className="del" title="Current only">
              D {summary.removed}
            </span>
          </div>
          <span title="File yang sudah di-resolve">
            {summary.resolved}/{summary.totalChanged} selesai
          </span>
        </div>

        <div className="sidebar-search-row">
          <div className="search-box">
            <Search size={12} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              placeholder="Filter file…"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Filter file atau folder"
            />
          </div>
          <button
            type="button"
            className="btn btn-icon sidebar-collapse-btn"
            onClick={handleToggleAllFolders}
            disabled={!hasFolders}
            title={allCollapsed ? 'Buka semua folder' : 'Tutup semua folder'}
            aria-label={allCollapsed ? 'Buka semua folder' : 'Tutup semua folder'}
          >
            {allCollapsed ? (
              <CopyPlus size={14} aria-hidden="true" />
            ) : (
              <CopyMinus size={14} aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="filter-tabs" role="tablist" aria-label="Filter status file">
          {(
            [
              ['all', 'Semua'],
              ['changed', 'Berubah'],
              ['unresolved', 'Pending'],
              ['resolved', 'Selesai'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`filter-tab ${filter === key ? 'active' : ''}`}
              onClick={() => onFilterChange(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="sidebar-tree-list scroller">
        {nodes.length === 0 ? (
          <div
            style={{
              padding: '20px 12px',
              textAlign: 'center',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            Tidak ada file yang cocok.
          </div>
        ) : (
          renderNodes(nodes, 0)
        )}
      </div>

      <div className="sidebar-footer">
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showUnchanged}
            onChange={onToggleShowUnchanged}
          />
          File identik ({summary.unchanged})
        </label>
      </div>
    </aside>
  );
}
