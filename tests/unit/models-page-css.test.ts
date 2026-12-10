import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The Models page stylesheet (p8-providers-overview, G4): every colour is a token from styles/tokens.css, so the file
// holds no hex colour and reads its colours through custom properties.

describe('the page stylesheet uses tokens only (G4)', () => {
  it('has no hex colour and reads colours through custom properties', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
    const css = readFileSync(join(root, 'src', 'renderer', 'models', 'ModelsPage.css'), 'utf8');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).toMatch(/var\(--/);
  });
});
