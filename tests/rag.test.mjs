import test from 'node:test';
import assert from 'node:assert/strict';
import { ATOM_FREE, runJoints, solveEven } from '../assets/js/rag/lines.js';

test('a narrow line with inline equations keeps the final phrase together', () => {
  const words = ['The', 'mean', 'update', 'gives', ATOM_FREE + ',', 'so', ATOM_FREE + '.', 'Substituting', 'yields'];
  const widths = [27, 41, 54, 36, 141, 17, 167, 98, 44];
  const tokens = words.map((text, i) => ({
    text, width: widths[i], chars: text.includes(ATOM_FREE) ? 1 : text.length, space: 4.5, joint: 0
  }));

  assert.deepEqual(solveEven(tokens, 324, 0, 16).breaks, [4, 6]);
  assert.deepEqual(solveEven(tokens, 720, 0, 16).breaks, []);
});

test('CJK break points preserve punctuation, nonbreaking spaces and joined emoji', () => {
  const text = '标题（插图）和图👩‍💻，共两张。图\u00a01';
  const cuts = runJoints(text, 'zh').map(([offset]) => offset);
  assert.ok(cuts.includes(text.indexOf('（')));
  for (const offset of cuts) {
    assert.doesNotMatch(text.slice(0, offset), /[（\u00a0]$/u);
    assert.doesNotMatch(text.slice(offset), /^[），。\u00a0]/u);
    const start = text.indexOf('👩‍💻');
    assert.ok(offset <= start || offset >= start + '👩‍💻'.length);
  }
});

test('spacing stays within the reading limits across column widths', () => {
  const words = 'A paragraph should stay readable when the reader changes the text size or the width of the window'.split(' ');
  const tokens = words.map(text => ({ text, width: text.length * 8, chars: text.length, space: 4, joint: 0 }));
  for (const width of [155, 210, 317, 440, 600]) {
    const { breaks, fit } = solveEven(tokens, width, 0, 16);
    assert.equal(fit.length, breaks.length + 1);
    for (const line of fit) {
      assert.ok(Math.abs(line.tracking) <= 0.32);
      assert.ok(Math.abs(line.wordSpacing) <= 0.8);
      assert.ok(line.width <= width);
    }
    assert.ok(fit.at(-1).tracking <= 0);
    assert.ok(fit.at(-1).wordSpacing <= 0);
  }
});
