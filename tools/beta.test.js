import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beta } from './beta.js';

test('beta: salvataggi, indirizzo e nome separati dal gioco vero', () => {
  const root = path.join(import.meta.dirname, '..'),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-beta-')),
    text = f => fs.readFileSync(path.join(dir, f), 'utf8');
  try {
    for (const f of ['config.js', 'index.html', 'manifest.webmanifest']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
    assert.throws(() => beta(dir, "x';alert(1)"), /Versione/);
    beta(dir, 'abcdef0123456');
    const window = {};
    new Function('window', text('config.js'))(window);
    assert.equal(window.PC_CONFIG.beta, 'abcdef0');
    assert.equal(window.PC_CONFIG.site, 'https://airgvn.github.io/punto-cieco/beta/');
    assert.match(text('index.html'), /name="robots" content="noindex"/);
    assert.equal(JSON.parse(text('manifest.webmanifest')).short_name, 'Punto cieco beta');
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), /PC_CONFIG\.beta/);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
