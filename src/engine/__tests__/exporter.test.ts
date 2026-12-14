import { describe, expect, it } from 'vitest';
import { compareFolders, DEFAULT_IGNORE_PATTERNS } from '../folderTree';
import { planFolderOperations } from '../exporter';
import type { FileContent, FileResolutionState } from '../../types/diff';

function txt(text: string): FileContent {
  return { isBinary: false, text, size: text.length };
}

describe('exporter planFolderOperations', () => {
  it('plans write, create, and delete operations based on user merge resolutions', () => {
    const current = new Map<string, FileContent>([
      ['src/app.ts', txt('const v = 1;\n')],
      ['src/old.ts', txt('legacy\n')],
      ['README.md', txt('same\n')],
    ]);

    const incoming = new Map<string, FileContent>([
      ['src/app.ts', txt('const v = 2;\n')],
      ['src/new.ts', txt('fresh\n')],
      ['README.md', txt('same\n')],
    ]);

    const files = compareFolders(current, incoming, {
      ignorePatterns: DEFAULT_IGNORE_PATTERNS,
      ignoreWhitespace: false,
      showUnchangedFiles: true,
      contextLines: 3,
    });

    const resolutions: Record<string, FileResolutionState> = {
      'src/app.ts': { hunkChoices: { 'hunk-0': { choice: 'incoming' } } },
      'src/new.ts': { hunkChoices: {}, fileAction: 'incoming' },
      'src/old.ts': { hunkChoices: {}, fileAction: 'delete' },
    };

    const ops = planFolderOperations(files, resolutions);
    expect(ops).toHaveLength(3);
    expect(ops.find((o) => o.path === 'src/app.ts')).toMatchObject({
      action: 'write',
      text: 'const v = 2;\n',
    });
    expect(ops.find((o) => o.path === 'src/new.ts')).toMatchObject({
      action: 'create',
      text: 'fresh\n',
    });
    expect(ops.find((o) => o.path === 'src/old.ts')).toMatchObject({
      action: 'delete',
    });
  });

  it('skips modified files when user accepts current unchanged content', () => {
    const current = new Map<string, FileContent>([['a.txt', txt('keep\n')]]);
    const incoming = new Map<string, FileContent>([['a.txt', txt('change\n')]]);

    const files = compareFolders(current, incoming, {
      ignorePatterns: [],
      ignoreWhitespace: false,
      showUnchangedFiles: true,
      contextLines: 3,
    });

    const ops = planFolderOperations(files, {
      'a.txt': { hunkChoices: { 'hunk-0': { choice: 'current' } } },
    });

    expect(ops).toHaveLength(0);
  });
});
