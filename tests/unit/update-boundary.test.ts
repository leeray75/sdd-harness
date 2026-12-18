import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The update boundary (D75, p9-auto-update, AC1). Only the update folder under src/main imports electron-updater, and
// the feed in electron-builder.yml names the public repo and keeps the draft release type. The scans read source text.

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** Every .ts and .tsx file under a folder of the repo, as repo-relative POSIX paths. */
function sourceFiles(relative: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const path = join(dir, name).replace(/\\/g, '/');
      if (statSync(join(ROOT, path)).isDirectory()) {
        walk(path);
      } else if (name.endsWith('.ts') || name.endsWith('.tsx')) {
        found.push(path);
      }
    }
  };
  walk(relative);
  return found;
}

function textOf(relative: string): string {
  return readFileSync(join(ROOT, relative), 'utf8');
}

/** An import, re-export, require() or dynamic import() of electron-updater, in either quote style. */
const UPDATER_IMPORT =
  /(?:from\s*|require\(\s*|import\(\s*|import\s+|export\s+\*\s+from\s*)['"]electron-updater(?:\/[^'"]*)?['"]/;

describe('only the update folder imports electron-updater (AC1, D75)', () => {
  it('no file under src outside src/main/update names electron-updater as an import', () => {
    const files = sourceFiles('src');
    expect(files.length).toBeGreaterThan(40);
    for (const file of files) {
      if (file.startsWith('src/main/update/')) continue;
      expect(textOf(file), file).not.toMatch(UPDATER_IMPORT);
    }
  });

  it('electron-updater is a runtime dependency, not a dev dependency', () => {
    const pkg = JSON.parse(textOf('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.['electron-updater']).toBeTruthy();
    expect(pkg.devDependencies?.['electron-updater']).toBeUndefined();
  });
});

describe('the feed in electron-builder.yml (AC1, D75)', () => {
  it('publish names the public repo and keeps the draft release type', () => {
    const yml = textOf('electron-builder.yml');
    const publish = yml.slice(yml.indexOf('\npublish:'));
    expect(publish).toMatch(/provider: github/);
    expect(publish).toMatch(/owner: leeray75/);
    expect(publish).toMatch(/repo: sdd-harness/);
    expect(publish).toMatch(/releaseType: draft/);
  });
});
