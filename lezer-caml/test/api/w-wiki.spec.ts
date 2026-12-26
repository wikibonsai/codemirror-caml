import assert from 'node:assert/strict';
import { parser as mdParser } from '@lezer/markdown';

import * as lezerWikirefs from '@wikibonsai/lezer-wikirefs';
import type { WikiRefTestCase } from '@wikibonsai/wikirefs-spec';
import { wikiMixedCases } from '@wikibonsai/wikirefs-spec';

import { parseNodes, testPairs, testNoNode, findNode, findAll } from './util';
import type { TreeNode } from './util';
import { caml } from '../../src/index';
import type { CamlOpts } from '../../src/index';

/**
 * co-registered parse: caml owns the attr block; lezer-wikirefs' INLINE `[[ref]]` parser
 * highlights the wiki VALUES; its BLOCK wikiattr parser is DISABLED so caml owns the attr
 * line (the hand-off — see lezer-caml/src/lib/caml.ts). Mirrors the real editor wiring
 */
function parseDual(text: string, opts?: CamlOpts): TreeNode[] {
  const p = mdParser.configure([caml(opts), lezerWikirefs.wikirefs({ attrs: { enable: false } })]);
  const nodes: TreeNode[] = [];
  p.parse(text).iterate({
    enter(n) {
      nodes.push({ name: n.name, from: n.from, to: n.to, text: text.slice(n.from, n.to) });
    },
  });
  return nodes;
}


// caml WITH wiki VALUES — caml owns the attr line and delegates the `[[ref]]` value to
// the installed inline parsers (cm-wikirefs when present). These tests register caml
// alone, so they assert caml's side of the hand-off (own the key, release/mark the ref);
// the co-registered dual (caml + lezer-wikirefs) lives in its own describe below.
describe('caml', () => {

  describe('wiki values (caml owns the attr, delegates the value)', () => {

    // caml OWNS `: key :: [[ref]]` and delegates the value to the installed inline
    // parsers (cm-wikirefs). In isolation (no wikirefs) the value stays plain, but
    // the KEY is always parsed.
    it('parses the key of a wiki-value line (does not decline)', () => {
      const nodes = parseNodes(': author :: [[someone]]');
      assert.ok(findNode(nodes, 'CamlAttribute'));
      assert.strictEqual(findNode(nodes, 'CamlKey')?.text, 'author');
    });

    it('does not create CamlValue for [[wikiref]] (delegated)', testNoNode({
      mkdn: ': author :: [[someone]]',
      name: 'CamlValue',
    }));

    it('does not create CamlValue for ![[embed]] (delegated)', testNoNode({
      mkdn: ': preview :: ![[image]]',
      name: 'CamlValue',
    }));

    it('emits CamlComma for commas in a wiki-value list', () => {
      assert.strictEqual(findAll(parseNodes(': tags :: [[a]], [[b]]'), 'CamlComma').length, 1);
    });

    it('fires addAttr with (key, target) for each wiki ref', () => {
      const attrs: [string, string][] = [];
      parseNodes(': type :: [[a]], [[b]]', { addAttr: (k, v) => attrs.push([k, v]) });
      assert.deepStrictEqual(attrs, [['type', 'a'], ['type', 'b']]);
    });

  });

  describe('header / label demotes the line to a typed wikilink (caml declines)', () => {

    // the single-ref label / header / trailing-content + invalid-stays-string rows are
    // the shared caml-spec wiki cases — spec-conformance.spec.ts runs camlWikiParseCases
    // (standalone + dual) as the net. These two pin the forms the spec catalog does NOT
    // carry: the spaced caml key, and comma lists (node-tree assertion, not payload).
    it('declines the spaced caml form (`: key :: [[a|b]]`)', testNoNode({
      mkdn: ': author :: [[a|alias]]',
      name: 'CamlAttribute',
    }));

    it('declines a comma list containing a labelled ref', testNoNode({
      mkdn: ': type :: [[a|x]], [[b]]',
      name: 'CamlAttribute',
    }));

    // the shared SAME-LINE fall-through cases from wikirefs-spec (mixed.ts): an attr-shaped
    // line that is actually a typed wikilink. caml must decline each so wikirefs' inline
    // parser owns the ref. excluded: footnote rows (a gfm-render concern, covered in the
    // wikirefs parsers), caml:false rows (caml legitimately eats them), and multi-line
    // "link on a later line" rows (the empty `: key ::` is a separate key-only line, which
    // lezer legitimately highlights as an in-progress attr; the link is on its own line).
    const declineCases: WikiRefTestCase[] = wikiMixedCases.filter(
      (tc: WikiRefTestCase): boolean => tc.descr.includes('fall-through; wikiattr -> wikilink')
                                     && !tc.descr.includes('footnote')
                                     && tc.caml !== false
                                     && !tc.mkdn.includes('\n\n'),
    );
    for (const tc of declineCases) {
      it(`declines (spec): ${tc.descr}`, () => {
        assert.strictEqual(findNode(parseNodes(tc.mkdn), 'CamlAttribute'), undefined);
      });
    }

  });

  describe('wiki list values (mkdn-separated)', () => {

    // wiki list items are CONSUMED into the caml block, refs DELEGATED to the installed
    // inline parsers via cx.parser.parseInline (same mechanism as inline wiki values)
    it('consumes `- [[ref]]` list items (ref delegated, bullet is a mark)', () => {
      const nodes = parseNodes(': children ::\n'
                             + '- [[a]]\n'
                             + '- [[b]]');
      assert.ok(findNode(nodes, 'CamlAttribute'));
      assert.strictEqual(findNode(nodes, 'CamlKey')?.text, 'children');
      // consumed, not released: no markdown list forms
      assert.strictEqual(findNode(nodes, 'ListItem'), undefined);
      // no CamlValue over the [[ref]] (delegated, like inline wiki values)
      assert.strictEqual(findNode(nodes, 'CamlValue'), undefined);
      // bullets are structural marks: ':' + '::' + 2 bullets
      assert.strictEqual(findAll(nodes, 'CamlMark').length, 4);
    });

    it('CamlAttribute spans the whole wiki list', () => {
      const text = ': children ::\n'
                 + '- [[a]]\n'
                 + '- [[b]]';
      const attr = findNode(parseNodes(text), 'CamlAttribute');
      assert.ok(attr && attr.to === text.length);
    });

    it('consumes `*` and `+` wiki list items too', () => {
      assert.strictEqual(findNode(parseNodes(': rel ::\n'
                                           + '* [[a]]'), 'ListItem'), undefined);
      assert.strictEqual(findNode(parseNodes(': rel ::\n'
                                           + '+ [[a]]'), 'ListItem'), undefined);
    });

    it('consumes indented `  - [[ref]]` wiki list items', () => {
      assert.strictEqual(findNode(parseNodes(': rel ::\n'
                                           + '  - [[a]]'), 'ListItem'), undefined);
    });

    it('consumes `- ![[embed]]` wiki list items', () => {
      assert.strictEqual(findNode(parseNodes(': gallery ::\n'
                                           + '- ![[img]]'), 'ListItem'), undefined);
    });

    it('primitives AFTER a wiki item keep caml highlighting', () => {
      const text = ':test::\n'
                 + '- test\n'
                 + '- [[authors-problem]]\n'
                 + '- string\n'
                 + '- 10';
      const nodes = parseNodes(text);
      const values = findAll(nodes, 'CamlValue').map(v => v.text);
      assert.deepStrictEqual(values, ['test', 'string', '10']);
      assert.strictEqual(findNode(nodes, 'ListItem'), undefined);
      const attr = findNode(nodes, 'CamlAttribute');
      assert.ok(attr && attr.to === text.length, 'block spans the whole list');
    });

    it('still keeps non-wiki `- scalar` list items as CamlValue (bullets as marks)', testPairs({
      mkdn: ': tags ::\n'
          + '- foo\n'
          + '- bar',
      tags: [
        ['Document',      ': tags ::\n'
                        + '- foo\n'
                        + '- bar'],
        ['CamlAttribute', ': tags ::\n'
                        + '- foo\n'
                        + '- bar'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlMark',      '-'],
        ['CamlValue',     'foo'],
        ['CamlMark',      '-'],
        ['CamlValue',     'bar'],
      ],
    }));

    it(
      'releases a flush-left list that follows a VALUE-bearing key (bold/italic stay markdown)',
      () => {
        // a flush-left list is a caml value only right after an EMPTY-value key — here
        // `title` has a value, so the list is a real markdown list
        const nodes = parseNodes(': title :: My Note\n'
                               + '- item one\n'
                               + '- item two');
        assert.ok(findNode(nodes, 'ListItem'), 'list after a value-bearing key must stay a list');
        assert.strictEqual(findAll(nodes, 'CamlValue').length, 1);   // only "My Note"
      },
    );

  });

  describe('consecutive attr blocks (caml owns wiki + plain lines)', () => {

    // caml OWNS every :key::value line (wiki values delegated to inline), so a
    // wiki-value line following a plain caml line is grouped, not released, and the
    // key of each is parsed (the index-file frontmatter shape).
    it('groups a plain line + a following wiki-value line into one block', () => {
      const nodes = parseNodes(': id :: x\n'
                             + ': require :: [[a]]');
      assert.strictEqual(findAll(nodes, 'CamlAttribute').length, 1);
      const keys = findAll(nodes, 'CamlKey').map(k => k.text);
      assert.deepStrictEqual(keys, ['id', 'require']);
    });

    it('groups consecutive NON-wiki caml lines into one block', testPairs({
      mkdn: ': a :: 1\n'
          + ': b :: 2',
      tags: [
        ['Document',      ': a :: 1\n'
                        + ': b :: 2'],
        ['CamlAttribute', ': a :: 1\n'
                        + ': b :: 2'],
        ['CamlMark',      ':'],
        ['CamlKey',       'a'],
        ['CamlMark',      '::'],
        ['CamlValue',     '1'],
        ['CamlMark',      ':'],
        ['CamlKey',       'b'],
        ['CamlMark',      '::'],
        ['CamlValue',     '2'],
      ],
    }));

    // a SECOND wikiattr with an alignment-padded key (`: step  ::`) following a wiki
    // list must keep caml highlighting (not be swallowed as a lazy list continuation)
    it('a second attr after a wiki list keeps its key (padded keys align)', () => {
      const text: string =
          ': stage ::\n'
        + '- [[prepare-bibliography]]\n'
        + ': step  ::\n'
        + '- [[inspect-passages]]\n'
        + '- [[analyze-discussion]]';
      const nodes = parseNodes(text);
      assert.strictEqual(findAll(nodes, 'CamlAttribute').length, 1, 'one contiguous block');
      assert.deepStrictEqual(findAll(nodes, 'CamlKey').map(k => k.text), ['stage', 'step']);
      assert.strictEqual(findNode(nodes, 'ListItem'), undefined, 'no markdown list forms');
      const attr = findNode(nodes, 'CamlAttribute');
      assert.ok(attr && attr.to === text.length, 'block spans both attrs');
    });

  });

});

// the actual co-registered hand-off: caml + lezer-wikirefs on one markdown parser
// (wikirefs' block wikiattr parser disabled). caml owns the attr line; wikirefs' inline
// parser upgrades the `[[ref]]` VALUES to WikiLink nodes. Mirrors the tendr-app editor.
describe('caml + wikirefs (co-registered)', () => {

  it('caml owns the attr; wikirefs inline upgrades the [[ref]] to a WikiLink', () => {
    const nodes = parseDual(': link :: [[a]]');
    assert.ok(findNode(nodes, 'CamlAttribute'), 'caml owns the attr block');
    assert.strictEqual(findNode(nodes, 'CamlKey')?.text, 'link');
    assert.ok(findNode(nodes, 'WikiLink'), 'wikirefs inline parses the [[ref]]');
    assert.strictEqual(findNode(nodes, 'WikiLinkTarget')?.text, 'a');
  });

  it('wikirefs BLOCK wikiattr parser is disabled — caml owns the attr, not wikirefs', () => {
    const nodes = parseDual(': link :: [[a]]');
    assert.strictEqual(findAll(nodes, 'CamlAttribute').length, 1);
    assert.strictEqual(findNode(nodes, 'WikiAttr'), undefined, 'no wikirefs WikiAttr block node');
  });

  it(
    'mixed wiki + primitive inline list: WikiLink for the ref + CamlComma for the separator',
    () => {
      const nodes = parseDual(': tags :: [[a]], 2');
      assert.ok(findNode(nodes, 'WikiLink'), '[[a]] upgraded by wikirefs');
      assert.strictEqual(findAll(nodes, 'CamlComma').length, 1, 'caml marks the comma');
    },
  );

  it(
    'mixed mkdn list: `- scalar` stays CamlValue, `- [[ref]]` delegates to a WikiLink IN the block',
    () => {
      const nodes = parseDual(
        ': items ::\n'
        + '- scalar\n'
        + '- [[a]]\n'
        + '- 10\n',
      );
      const values: string[] = findAll(nodes, 'CamlValue').map((v) => v.text);
      assert.ok(values.includes('scalar'), 'primitive item stays a caml value (bullet is a mark)');
      assert.ok(findNode(nodes, 'WikiLink'), 'wiki list item upgraded to a WikiLink');
      // the primitive AFTER the wiki item must stay caml too
      assert.ok(values.includes('10'), 'primitive after the wiki item stays a caml value');
      assert.strictEqual(
        findNode(nodes, 'ListItem'),
        undefined,
        'no markdown list forms inside the attr',
      );
    },
  );

  it('standalone contrast: without wikirefs, the same [[ref]] yields no WikiLink', () => {
    assert.strictEqual(findNode(parseNodes(': link :: [[a]]'), 'WikiLink'), undefined);
  });

  // a label/header demotes `:type::[[ref|label]]` to a TYPED wikilink: caml declines,
  // wikirefs' inline colon parser owns it (linktype + target + label).
  it('a labelled ref is a typed wikilink, not a caml attr (caml declines)', () => {
    const nodes = parseDual(':test::[[bk.how-to-read-a-book|the book]]');
    assert.strictEqual(findNode(nodes, 'CamlAttribute'), undefined, 'caml declines the line');
    assert.ok(findNode(nodes, 'WikiLink'), 'wikirefs owns it as a typed link');
    assert.strictEqual(findNode(nodes, 'WikiLinkType')?.text, 'test', 'linktype, not a caml key');
    assert.strictEqual(findNode(nodes, 'WikiLinkTarget')?.text, 'bk.how-to-read-a-book');
    assert.strictEqual(findNode(nodes, 'WikiLinkLabel')?.text, 'the book');
  });

  it('a headered ref is a typed wikilink, not a caml attr (caml declines)', () => {
    const nodes = parseDual(':test::[[bk.how-to-read-a-book#ch1]]');
    assert.strictEqual(findNode(nodes, 'CamlAttribute'), undefined);
    assert.strictEqual(findNode(nodes, 'WikiLinkType')?.text, 'test');
    assert.strictEqual(findNode(nodes, 'WikiLinkHeader')?.text, 'ch1');
  });

  // dual: a second attr after a wiki list; every ref renders as a WikiLink and BOTH
  // keys stay caml
  it('a second attr after a wiki list keeps its key (dual)', () => {
    const nodes = parseDual(
      ': stage ::\n'
      + '- [[prepare-bibliography]]\n'
      + ': step  ::\n'
      + '- [[inspect-passages]]\n'
      + '- [[analyze-discussion]]',
    );
    assert.deepStrictEqual(findAll(nodes, 'CamlKey').map(k => k.text), ['stage', 'step']);
    assert.strictEqual(findAll(nodes, 'WikiLink').length, 3, 'all refs upgraded');
    assert.strictEqual(findNode(nodes, 'ListItem'), undefined, 'no markdown list forms');
  });

});
