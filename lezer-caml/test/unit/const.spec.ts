import assert from 'node:assert/strict';

import { CAML_LINE_RE } from '../../src/util/const';


/** `groups`: [prefix, key, separator], or null when the line is not a caml line */
function testLine(params: { line: string; groups: [string, string, string] | null }): () => void {
  return (): void => {
    const match: RegExpExecArray | null = CAML_LINE_RE.exec(params.line);
    assert.deepStrictEqual(match ? [match[1], match[2], match[3]] : null, params.groups);
  };
}

describe('CAML_LINE_RE', () => {

  describe('matches', () => {

    it('splits a prefixed line into prefix, key and separator', testLine({
      line: ': title :: value',
      groups: [': ', 'title', ' ::'],
    }));

    it('gives an unprefixed line an empty prefix', testLine({
      line: 'title :: value',
      groups: ['', 'title', ' ::'],
    }));

    it('keeps the spaces of a multi-word key inside the key', testLine({
      line: 'my key :: value',
      groups: ['', 'my key', ' ::'],
    }));

    it('puts leading and padding whitespace in the prefix and separator, not the key', testLine({
      line: '  :  key  ::  value',
      groups: ['  :  ', 'key', '  ::'],
    }));

    it('matches a key with no value after the separator', testLine({
      line: ': tags ::',
      groups: [': ', 'tags', ' ::'],
    }));

  });

  describe('does not match', () => {

    it('a yaml single colon line', testLine({
      line: 'key: value',
      groups: null,
    }));

    it('a separator with no key', testLine({
      line: ':: value',
      groups: null,
    }));

    it('a key holding a bracket', testLine({
      line: '[a] :: value',
      groups: null,
    }));

    it('a key holding an exclamation mark', testLine({
      line: 'k!x :: value',
      groups: null,
    }));

  });

});
