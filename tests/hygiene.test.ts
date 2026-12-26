import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectFiles(full));
    } else if (/\.(ts|tsx|js|jsx|css|html|json|jsonc|txt|svg)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('privacy & deployment hygiene', () => {
  it('contains zero references to Hany El-Sherif photo or personal data in app/worker/public', () => {
    const files = [
      ...collectFiles('src'),
      ...collectFiles('worker'),
      ...collectFiles('public'),
      'index.html',
    ];
    const banned = ['hany-elsherif', 'hanyelsherif', 'هاني مصطفى', 'هاني الشريف', 'أستاذ هاني', 'api.qrserver.com'];

    for (const file of files) {
      const text = readFileSync(file, 'utf8').toLowerCase();
      for (const needle of banned) {
        expect(text.includes(needle.toLowerCase()), `Found banned string "${needle}" in ${file}`).toBe(false);
      }
    }
  });

  it('keeps templates-preview excluded in .gitignore', () => {
    const gi = readFileSync('.gitignore', 'utf8');
    expect(gi).toContain('templates-preview/');
  });
});
