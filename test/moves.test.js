import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bake } from '../tools/bake.js';

test('the ready-made moves match their source: if this fails, run node tools/bake.js', async () => {
  assert.ok((await bake()).equals(await readFile(new URL('../public/models/moves.bin', import.meta.url))));
});
