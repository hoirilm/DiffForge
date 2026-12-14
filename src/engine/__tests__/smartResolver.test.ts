import { describe, expect, it } from 'vitest';
import { compareFolders, DEFAULT_IGNORE_PATTERNS } from '../folderTree';
import { buildMergedText } from '../diffEngine';
import { runSmartAutoResolve } from '../smartResolver';
import type { FileContent } from '../../types/diff';

function txt(text: string): FileContent {
  return { isBinary: false, text, size: text.length };
}

describe('smartResolver', () => {
  const settings = {
    ignorePatterns: DEFAULT_IGNORE_PATTERNS,
    ignoreWhitespace: false,
    showUnchangedFiles: true,
    contextLines: 3,
  };

  it('auto-resolves whitespace-only, pure additions, imports, env keys, and disjoint JSON while keeping real conflicts pending', () => {
    const current = new Map<string, FileContent>([
      [
        'src/code.ts',
        txt(
          [
            "import { a } from './a';",
            "import { b } from './b';",
            '',
            'const x   =   1;',
            'function calc() {',
            '  return 100;',
            '}',
            '',
          ].join('\n')
        ),
      ],
      [
        '.env',
        txt('PORT=3000\nCURRENT_KEY=abc\n'),
      ],
      [
        'package.json',
        txt('{\n  "name": "app",\n  "scripts": { "dev": "vite" }\n}\n'),
      ],
      ['src/onlyCurrent.ts', txt('keep me\n')],
    ]);

    const incoming = new Map<string, FileContent>([
      [
        'src/code.ts',
        txt(
          [
            "import { a } from './a';",
            "import { c } from './c';",
            '',
            'const x = 1;',
            'function calc() {',
            '  return 200;',
            '}',
            'export const added = true;',
            '',
          ].join('\n')
        ),
      ],
      [
        '.env',
        txt('PORT=3000\nINCOMING_KEY=xyz\n'),
      ],
      [
        'package.json',
        txt('{\n  "name": "app",\n  "scripts": { "dev": "vite", "lint": "eslint ." }\n}\n'),
      ],
      ['src/onlyIncoming.ts', txt('new file\n')],
    ]);

    const files = compareFolders(current, incoming, settings);
    const result = runSmartAutoResolve(files, {}, {
      preset: 'safe',
      copyNewIncomingFiles: true,
      keepCurrentOnlyFiles: true,
      overwriteExisting: false,
    });

    // Import merge + whitespace-only + pure addition + env merge + json merge should resolve
    expect(result.breakdown.importMerge).toBe(1);
    expect(result.breakdown.whitespace).toBe(1);
    expect(result.breakdown.pureAddition).toBe(1);
    expect(result.breakdown.envMerge).toBe(1);
    expect(result.breakdown.jsonMerge).toBe(1);
    expect(result.breakdown.newFilesCopied).toBe(1);
    expect(result.breakdown.currentFilesKept).toBe(1);

    // Substantive conflict (`return 100;` vs `return 200;`) stays Pending
    expect(result.remainingConflicts).toBe(1);

    // Verify merged JSON contains both scripts cleanly
    const pkgFile = files.find((f) => f.path === 'package.json')!;
    const mergedPkg = JSON.parse(
      buildMergedText(pkgFile, result.nextResolutions['package.json'])
    );
    expect(mergedPkg.scripts).toEqual({ dev: 'vite', lint: 'eslint .' });

    // Verify merged .env contains both disjoint keys
    const envFile = files.find((f) => f.path === '.env')!;
    const mergedEnv = buildMergedText(envFile, result.nextResolutions['.env']);
    expect(mergedEnv).toContain('CURRENT_KEY=abc');
    expect(mergedEnv).toContain('INCOMING_KEY=xyz');

    // Verify new file copied and Current-only file safely kept (never auto-deleted)
    expect(result.nextResolutions['src/onlyIncoming.ts']?.fileAction).toBe('incoming');
    expect(result.nextResolutions['src/onlyCurrent.ts']?.fileAction).toBe('current');
  });

  it('respects existing manual choices unless overwriteExisting is enabled', () => {
    const current = new Map<string, FileContent>([['a.ts', txt('const a = 1;\n')]]);
    const incoming = new Map<string, FileContent>([['a.ts', txt('const a = 2;\n')]]);
    const files = compareFolders(current, incoming, settings);

    const existing = {
      'a.ts': { hunkChoices: { 'hunk-0': { choice: 'current' as const } } },
    };

    const preserved = runSmartAutoResolve(files, existing, {
      preset: 'prefer-incoming',
      copyNewIncomingFiles: true,
      keepCurrentOnlyFiles: true,
      overwriteExisting: false,
    });
    expect(preserved.nextResolutions['a.ts'].hunkChoices['hunk-0'].choice).toBe('current');

    const overwritten = runSmartAutoResolve(files, existing, {
      preset: 'prefer-incoming',
      copyNewIncomingFiles: true,
      keepCurrentOnlyFiles: true,
      overwriteExisting: true,
    });
    expect(overwritten.nextResolutions['a.ts'].hunkChoices['hunk-0'].choice).toBe('incoming');
  });
});
