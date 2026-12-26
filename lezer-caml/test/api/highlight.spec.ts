import assert from 'node:assert/strict';

import { classHighlighter, highlightTree } from '@lezer/highlight';
import { parser as mdParser } from '@lezer/markdown';
import type { Tree } from '@lezer/common';

import { caml } from '../../src/index';


/** `spans`: every highlighted [text, class] pair, in document order */
function testHighlight(params: { mkdn: string; spans: [string, string][] }): () => void {
  return (): void => {
    const tree: Tree = mdParser.configure([caml()]).parse(params.mkdn);
    const spans: [string, string][] = [];
    highlightTree(tree, classHighlighter, (from: number, to: number, cls: string) => {
      spans.push([params.mkdn.slice(from, to), cls]);
    });
    assert.deepStrictEqual(spans, params.spans);
  };
}

describe('caml', () => {

  describe('highlight tags', () => {

    it('tags markers as meta, the key as a property name and the value as a string', testHighlight({
      mkdn: ': title :: My Note',
      spans: [
        [':',       'tok-meta'],
        ['title',   'tok-propertyName'],
        ['::',      'tok-meta'],
        ['My Note', 'tok-string'],
      ],
    }));

    it('tags a comma as punctuation', testHighlight({
      mkdn: ': tags :: a, b',
      spans: [
        [':',    'tok-meta'],
        ['tags', 'tok-propertyName'],
        ['::',   'tok-meta'],
        ['a',    'tok-string'],
        [',',    'tok-punctuation'],
        ['b',    'tok-string'],
      ],
    }));

    it('tags a list bullet as meta', testHighlight({
      mkdn: ': tags ::\n'
          + '- a',
      spans: [
        [':',    'tok-meta'],
        ['tags', 'tok-propertyName'],
        ['::',   'tok-meta'],
        ['-',    'tok-meta'],
        ['a',    'tok-string'],
      ],
    }));

    it('tags a block-scalar indicator as meta', testHighlight({
      mkdn: ': note :: |\n'
          + '  line',
      spans: [
        [':',    'tok-meta'],
        ['note', 'tok-propertyName'],
        ['::',   'tok-meta'],
        ['|',    'tok-meta'],
        ['line', 'tok-string'],
      ],
    }));

  });

});
