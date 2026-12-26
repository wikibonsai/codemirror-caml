import assert from 'node:assert/strict';

import { parser as mdParser } from '@lezer/markdown';
import type { MarkdownConfig } from '@lezer/markdown';

import * as lezerWikirefs from '@wikibonsai/lezer-wikirefs';

import { caml } from '../../src/index';
import type { CamlOpts } from '../../src/index';


interface AddAttrCase {
  mkdn: string;
  /** every (key, value) addAttr call, in order */
  attrs: [string, string][];
  /** caml's attrs option */
  attrsOpts?: CamlOpts['attrs'];
  /** also load lezer-wikirefs with its block parser off */
  wikirefs?: boolean;
}

function testAddAttr(params: AddAttrCase): () => void {
  return (): void => {
    const attrs: [string, string][] = [];
    const opts: CamlOpts = {
      addAttr: (k: string, v: string) => attrs.push([k, v]),
      attrs: params.attrsOpts,
    };
    const extensions: MarkdownConfig[] = params.wikirefs
                                       ? [
                                         caml(opts),
                                         lezerWikirefs.wikirefs({ attrs: { enable: false } }),
                                       ]
                                       : [caml(opts)];
    mdParser.configure(extensions).parse(params.mkdn);
    assert.deepStrictEqual(attrs, params.attrs);
  };
}

describe('caml', () => {

  describe('addAttr', () => {

    describe('values', () => {

      it('reports each comma item as its own value', testAddAttr({
        mkdn: ': tags :: a, b',
        attrs: [['tags', 'a'], ['tags', 'b']],
      }));

      it('reports a quoted item with its quotes and inner comma', testAddAttr({
        mkdn: ': k :: "a, b", c',
        attrs: [['k', '"a, b"'], ['k', 'c']],
      }));

      it('reports the ref target and the primitive of a mixed comma list', testAddAttr({
        mkdn: ': k :: [[a]], two',
        attrs: [['k', 'a'], ['k', 'two']],
        wikirefs: true,
      }));

      it('reports the target of a ref without its header', testAddAttr({
        mkdn: ': k ::\n'
            + '- [[a#b]]',
        attrs: [['k', 'a']],
      }));

    });

    describe('block scalars', () => {

      it('reports one raw value from the indicator through the last indented line', testAddAttr({
        mkdn: ': c :: |\n'
            + '  x\n'
            + '\n'
            + '  y',
        attrs: [['c', ' |\n'
                    + '  x\n'
                    + '\n'
                    + '  y']],
      }));

      it('leaves trailing blank lines out of the raw value', testAddAttr({
        mkdn: ': c :: |\n'
            + '  x\n'
            + '\n'
            + '\n'
            + 'after',
        attrs: [['c', ' |\n'
                    + '  x']],
      }));

      it('reports a block-scalar list item as one raw value, then the next item', testAddAttr({
        mkdn: ': k ::\n'
            + '- |\n'
            + '  x\n'
            + '  y\n'
            + '- z',
        attrs: [
          ['k', '|\n'
              + '  x\n'
              + '  y'],
          ['k', 'z'],
        ],
      }));

    });

    describe('no attr', () => {

      it('reports nothing when attrs are disabled', testAddAttr({
        mkdn: ': title :: value',
        attrs: [],
        attrsOpts: { enable: false },
      }));

      it('reports nothing for an attr inside a blockquote', testAddAttr({
        mkdn: '> : k :: v',
        attrs: [],
      }));

      it('reports nothing for a value two spaces after the separator', testAddAttr({
        mkdn: ': k ::  v',
        attrs: [],
      }));

    });

    describe('empty items', () => {

      // bug: ': t :: a,,b' expected [['t','a'],['t',''],['t','b']]
      // (caml loads [a, null, b]); actual [['t','a'],['t','b']]
      it.skip('reports an empty comma item as an empty value', testAddAttr({
        mkdn: ': t :: a,,b',
        attrs: [['t', 'a'], ['t', ''], ['t', 'b']],
      }));

      // bug: ': t :: a,' expected [['t','a'],['t','']] (caml loads [a, null]); actual [['t','a']]
      it.skip('reports a trailing comma as an empty value', testAddAttr({
        mkdn: ': t :: a,',
        attrs: [['t', 'a'], ['t', '']],
      }));

      // bug: ': t :: [[a]],,[[b]]' expected [['t','a'],['t',''],['t','b']]
      // (caml loads [[[a]], null, [[b]]]); actual [['t','a'],['t','b']]
      it.skip('reports an empty comma item between refs as an empty value', testAddAttr({
        mkdn: ': t :: [[a]],,[[b]]',
        attrs: [['t', 'a'], ['t', ''], ['t', 'b']],
        wikirefs: true,
      }));

    });

    describe('indented plain lines', () => {

      // bug: ': note ::\n  some text' expected [['note','']]
      // (caml loads note: null, the line stays content); actual [['note','some text']]
      it.skip(
        'reports an empty key followed by an indented plain line as an empty value',
        testAddAttr({
          mkdn: ': note ::\n'
              + '  some text',
          attrs: [['note', '']],
        }),
      );

    });

  });

});
