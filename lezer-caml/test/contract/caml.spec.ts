import assert from 'node:assert/strict';

import { parser as mdParser } from '@lezer/markdown';
import type { MarkdownConfig } from '@lezer/markdown';
import type { Tree } from '@lezer/common';

import * as lezerWikirefs from '@wikibonsai/lezer-wikirefs';

import { caml } from '../../src/index';
import type { CamlOpts } from '../../src/index';


interface ContractCase {
  mkdn: string;
  /** caml's attrs option */
  attrs?: CamlOpts['attrs'];
  /** also load lezer-wikirefs, its block parser off, as the README pairs them */
  wikirefs?: boolean;
  /** every node of the parse, in document order: [name, source text] */
  tree: [string, string][];
  /** every addAttr call, in order: [key, value] */
  reported: [string, string][];
}

describe('contract: caml() in a lezer markdown parser', () => {

  const testCaml = (params: ContractCase) => (): void => {
    const reported: [string, string][] = [];
    const opts: CamlOpts = {
      addAttr: (k: string, v: string) => reported.push([k, v]),
      attrs: params.attrs,
    };
    const extensions: MarkdownConfig[] = params.wikirefs
                                       ? [
                                         caml(opts),
                                         lezerWikirefs.wikirefs({ attrs: { enable: false } }),
                                       ]
                                       : [caml(opts)];
    const tree: Tree = mdParser.configure(extensions).parse(params.mkdn);
    const nodes: [string, string][] = [];
    tree.iterate({ enter: (n) => { nodes.push([n.name, params.mkdn.slice(n.from, n.to)]); } });
    assert.deepStrictEqual(
      { tree: nodes, reported },
      { tree: params.tree, reported: params.reported },
    );
  };

  describe('success', () => {

    it('a note with a heading, an attr block and a paragraph', testCaml({
      mkdn: '# Note\n'
          + '\n'
          + ': title :: My Note\n'
          + ': tags :: a, b\n'
          + '\n'
          + 'Body text.',
      tree: [
        ['Document',      '# Note\n'
                        + '\n'
                        + ': title :: My Note\n'
                        + ': tags :: a, b\n'
                        + '\n'
                        + 'Body text.'],
        ['ATXHeading1',   '# Note'],
        ['HeaderMark',    '#'],
        ['CamlAttribute', ': title :: My Note\n'
                        + ': tags :: a, b'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'My Note'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlValue',     'a'],
        ['CamlComma',     ','],
        ['CamlValue',     'b'],
        ['Paragraph',     'Body text.'],
      ],
      reported: [['title', 'My Note'], ['tags', 'a'], ['tags', 'b']],
    }));

    it('an unprefixed attr', testCaml({
      mkdn: 'title :: Plain',
      tree: [
        ['Document',      'title :: Plain'],
        ['CamlAttribute', 'title :: Plain'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'Plain'],
      ],
      reported: [['title', 'Plain']],
    }));

    it('a block-scalar value', testCaml({
      mkdn: ': summary :: >\n'
          + '  first\n'
          + '  second',
      tree: [
        ['Document',      ': summary :: >\n'
                        + '  first\n'
                        + '  second'],
        ['CamlAttribute', ': summary :: >\n'
                        + '  first\n'
                        + '  second'],
        ['CamlMark',      ':'],
        ['CamlKey',       'summary'],
        ['CamlMark',      '::'],
        ['CamlMark',      '>'],
        ['CamlValue',     'first'],
        ['CamlValue',     'second'],
      ],
      reported: [['summary', ' >\n'
                           + '  first\n'
                           + '  second']],
    }));

    it('a list value mixing a primitive and a wikiref, paired with lezer-wikirefs', testCaml({
      mkdn: ': tags ::\n'
          + '- one\n'
          + '- [[two]]',
      wikirefs: true,
      tree: [
        ['Document',       ': tags ::\n'
                         + '- one\n'
                         + '- [[two]]'],
        ['CamlAttribute',  ': tags ::\n'
                         + '- one\n'
                         + '- [[two]]'],
        ['CamlMark',       ':'],
        ['CamlKey',        'tags'],
        ['CamlMark',       '::'],
        ['CamlMark',       '-'],
        ['CamlValue',      'one'],
        ['CamlMark',       '-'],
        ['WikiLink',       '[[two]]'],
        ['WikiLinkMark',   '[['],
        ['WikiLinkTarget', 'two'],
        ['WikiLinkMark',   ']]'],
      ],
      reported: [['tags', 'one'], ['tags', 'two']],
    }));

    it('a wikiref value without lezer-wikirefs keeps the attr and reports the target', testCaml({
      mkdn: ': author :: [[someone]]',
      tree: [
        ['Document',      ': author :: [[someone]]'],
        ['CamlAttribute', ': author :: [[someone]]'],
        ['CamlMark',      ':'],
        ['CamlKey',       'author'],
        ['CamlMark',      '::'],
        ['Link',          '[someone]'],
        ['LinkMark',      '['],
        ['LinkMark',      ']'],
      ],
      reported: [['author', 'someone']],
    }));

  });

  describe('edge', () => {

    it('a key with no value reports an empty value', testCaml({
      mkdn: ': draft ::',
      tree: [
        ['Document',      ': draft ::'],
        ['CamlAttribute', ': draft ::'],
        ['CamlMark',      ':'],
        ['CamlKey',       'draft'],
        ['CamlMark',      '::'],
      ],
      reported: [['draft', '']],
    }));

    it('an attr line right after a paragraph line is still an attr', testCaml({
      mkdn: 'para\n'
          + ': k :: v',
      tree: [
        ['Document',      'para\n'
                        + ': k :: v'],
        ['Paragraph',     'para'],
        ['CamlAttribute', ': k :: v'],
        ['CamlMark',      ':'],
        ['CamlKey',       'k'],
        ['CamlMark',      '::'],
        ['CamlValue',     'v'],
      ],
      reported: [['k', 'v']],
    }));

    it('a labelled wikiref value is not an attr', testCaml({
      mkdn: ': type :: [[a|b]]',
      tree: [
        ['Document',  ': type :: [[a|b]]'],
        ['Paragraph', ': type :: [[a|b]]'],
        ['Link',      '[a|b]'],
        ['LinkMark',  '['],
        ['LinkMark',  ']'],
      ],
      reported: [],
    }));

    it('an attr inside a blockquote is not an attr', testCaml({
      mkdn: '> : k :: v',
      tree: [
        ['Document',   '> : k :: v'],
        ['Blockquote', '> : k :: v'],
        ['QuoteMark',  '>'],
        ['Paragraph',  ': k :: v'],
      ],
      reported: [],
    }));

    it('disabled attrs leave the line a paragraph and report nothing', testCaml({
      mkdn: ': title :: value',
      attrs: { enable: false },
      tree: [
        ['Document',  ': title :: value'],
        ['Paragraph', ': title :: value'],
      ],
      reported: [],
    }));

  });

});
