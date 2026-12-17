import { describe, expect, it } from 'vitest';
import {
  buildFolderTree,
  collectFolderPaths,
  compareFolders,
  compareSingleFiles,
  DEFAULT_IGNORE_PATTERNS,
  filterTreeNodes,
  shouldIgnorePath,
} from '../folderTree';
import type { FileContent } from '../../types/diff';

function txt(text: string): FileContent {
  return { isBinary: false, text, size: text.length };
}

describe('folderTree', () => {
  it('matches segment and wildcard ignore patterns', () => {
    expect(shouldIgnorePath('node_modules/react/index.js', DEFAULT_IGNORE_PATTERNS)).toBe(true);
    expect(shouldIgnorePath('src/.git/config', DEFAULT_IGNORE_PATTERNS)).toBe(true);
    expect(shouldIgnorePath('logs/error.log', ['*.log'])).toBe(true);
    expect(shouldIgnorePath('src/components/App.tsx', DEFAULT_IGNORE_PATTERNS)).toBe(false);
  });

  it('compares nested folders recursively and rolls up child stats to parent folders', () => {
    const current = new Map<string, FileContent>([
      ['README.md', txt('same\n')],
      ['src/a.ts', txt('const x = 1;\n')],
      ['src/nested/onlyCurrent.ts', txt('old\n')],
      ['node_modules/pkg/index.js', txt('ignored\n')],
    ]);

    const incoming = new Map<string, FileContent>([
      ['README.md', txt('same\n')],
      ['src/a.ts', txt('const x = 2;\n')],
      ['src/nested/onlyIncoming.ts', txt('new\n')],
    ]);

    const items = compareFolders(current, incoming, {
      ignorePatterns: DEFAULT_IGNORE_PATTERNS,
      ignoreWhitespace: false,
      showUnchangedFiles: true,
      contextLines: 3,
    });

    expect(items.map((f) => `${f.path}:${f.status}`)).toEqual([
      'README.md:unchanged',
      'src/a.ts:modified',
      'src/nested/onlyCurrent.ts:removed',
      'src/nested/onlyIncoming.ts:added',
    ]);

    const tree = buildFolderTree(items, {
      'src/nested/onlyIncoming.ts': { hunkChoices: {}, fileAction: 'incoming' },
    });

    const srcFolder = tree.find((n) => n.name === 'src');
    expect(srcFolder?.type).toBe('folder');
    expect(srcFolder?.stats).toEqual({
      modified: 1,
      added: 1,
      removed: 1,
      unchanged: 0,
      totalChanged: 3,
      resolved: 1,
    });

    const unresolvedOnly = filterTreeNodes(tree, {
      filter: 'unresolved',
      showUnchanged: true,
      searchQuery: '',
      resolutions: {
        'src/nested/onlyIncoming.ts': { hunkChoices: {}, fileAction: 'incoming' },
      },
    });
    const unresolvedSrc = unresolvedOnly.find((n) => n.name === 'src');
    expect(unresolvedSrc?.children?.length).toBe(2); // a.ts + nested(onlyCurrent.ts)

    expect(collectFolderPaths(tree)).toEqual(['src', 'src/nested']);
  });

  it('compares two individual files directly even when filenames differ', () => {
    const diff = compareSingleFiles(
      { name: 'config.json', content: txt('{\n  "port": 3000\n}\n') },
      { name: 'config.prod.json', content: txt('{\n  "port": 8080\n}\n') },
      {
        ignorePatterns: [],
        ignoreWhitespace: false,
        showUnchangedFiles: true,
        contextLines: 3,
      }
    );

    expect(diff.path).toBe('config.json');
    expect(diff.status).toBe('modified');
    expect(diff.hunkCount).toBe(1);
    expect(diff.addedLines).toBe(1);
    expect(diff.removedLines).toBe(1);

    const same = compareSingleFiles(
      { name: 'a.txt', content: txt('hello\n') },
      { name: 'b.txt', content: txt('hello\n') },
      {
        ignorePatterns: [],
        ignoreWhitespace: false,
        showUnchangedFiles: true,
        contextLines: 3,
      }
    );
    expect(same.status).toBe('unchanged');
    expect(same.hunkCount).toBe(0);
  });
});
