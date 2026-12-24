import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Sans cette empreinte à jour, le navigateur bloque le script d'index.html en production.
test('la politique de sécurité autorise le script d’index.html', () => {
  const html = readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
  const headers = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.flatMap(h => h.headers);
  const csp = headers.find(h => h.key === 'Content-Security-Policy').value;
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    assert.ok(csp.includes(`'sha256-${createHash('sha256').update(code).digest('base64')}'`));
  }
  assert.ok(!/script-src[^;]*unsafe/.test(csp));
});
