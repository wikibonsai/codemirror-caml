import assert from 'node:assert/strict';
import { parseNodes, findNode, testPairs, testNoNode } from './util';


// caml WITHOUT the wikirefs sibling — plain caml attribute syntax (keys, markers,
// primitive + multiline values). Wiki-VALUE handling (the [[ref]] hand-off) lives in
// w-wiki.spec.ts.
describe('caml', () => {

  describe('prefixed', () => {

    it('parses : key :: value', testPairs({
      mkdn: ': title :: My Note',
      tags: [
        ['Document',      ': title :: My Note'],
        ['CamlAttribute', ': title :: My Note'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'My Note'],
      ],
    }));

    it('creates markers for : and ::', testPairs({
      mkdn: ': title :: value',
      tags: [
        ['Document',      ': title :: value'],
        ['CamlAttribute', ': title :: value'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'value'],
      ],
    }));

    it('no padding : key::value', testPairs({
      mkdn: ':title::value',
      tags: [
        ['Document',      ':title::value'],
        ['CamlAttribute', ':title::value'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'value'],
      ],
    }));

    it('extra padding :  key  ::  value', testPairs({
      mkdn: ':  title  :: My Note',
      tags: [
        ['Document',      ':  title  :: My Note'],
        ['CamlAttribute', ':  title  :: My Note'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'My Note'],
      ],
    }));

  });

  describe('unprefixed', () => {

    it('parses key :: value', testPairs({
      mkdn: 'title :: My Note',
      tags: [
        ['Document',      'title :: My Note'],
        ['CamlAttribute', 'title :: My Note'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'My Note'],
      ],
    }));

    it('no prefix marker for unprefixed', testPairs({
      mkdn: 'title :: value',
      tags: [
        ['Document',      'title :: value'],
        ['CamlAttribute', 'title :: value'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'value'],
      ],
    }));

  });

  describe('multiple attributes', () => {

    it('consecutive CAML lines form one block', testPairs({
      mkdn: ': title :: My Note\n'
          + ': tags :: foo',
      tags: [
        ['Document',      ': title :: My Note\n'
                        + ': tags :: foo'],
        ['CamlAttribute', ': title :: My Note\n'
                        + ': tags :: foo'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'My Note'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlValue',     'foo'],
      ],
    }));

  });

  describe('value types', () => {

    it('string value', testPairs({
      mkdn: ': title :: My Note',
      tags: [
        ['Document',      ': title :: My Note'],
        ['CamlAttribute', ': title :: My Note'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'My Note'],
      ],
    }));

    it('numeric value', testPairs({
      mkdn: ': count :: 42',
      tags: [
        ['Document',      ': count :: 42'],
        ['CamlAttribute', ': count :: 42'],
        ['CamlMark',      ':'],
        ['CamlKey',       'count'],
        ['CamlMark',      '::'],
        ['CamlValue',     '42'],
      ],
    }));

    it('boolean value', testPairs({
      mkdn: ': draft :: true',
      tags: [
        ['Document',      ': draft :: true'],
        ['CamlAttribute', ': draft :: true'],
        ['CamlMark',      ':'],
        ['CamlKey',       'draft'],
        ['CamlMark',      '::'],
        ['CamlValue',     'true'],
      ],
    }));

    it('no value (key only)', testPairs({
      mkdn: ': tags ::',
      tags: [
        ['Document',      ': tags ::'],
        ['CamlAttribute', ': tags ::'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
      ],
    }));

    it('no value before a thematic break (attr, not setext heading)', testPairs({
      mkdn: ':tags::\n'
          + '---',
      tags: [
        ['Document',       ':tags::\n'
                         + '---'],
        ['CamlAttribute',  ':tags::'],
        ['CamlMark',       ':'],
        ['CamlKey',        'tags'],
        ['CamlMark',       '::'],
        ['HorizontalRule', '---'],
      ],
    }));

    it('no value before a blockquote (attr, then blockquote)', testPairs({
      mkdn: ':tags::\n'
          + '> quote',
      tags: [
        ['Document',      ':tags::\n'
                        + '> quote'],
        ['CamlAttribute', ':tags::'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['Blockquote',    '> quote'],
        ['QuoteMark',     '>'],
        ['Paragraph',     'quote'],
      ],
    }));

  });

  describe('multiline strings (block scalars)', () => {

    it('folded (>) block spans key + indicator + indented content', () => {
      const attr = findNode(parseNodes(
        ':key:: >\n'
        + '  folded content\n'
        + '  more\n',
      ), 'CamlAttribute');
      assert.ok(attr && attr.text.includes('folded content') && attr.text.includes('more'));
    });

    it('folded (>) indicator is a marker (CamlMark), not a value', testPairs({
      mkdn: ':key:: >\n'
          + '  content\n',
      tags: [
        ['Document',      ':key:: >\n'
                        + '  content\n'],
        ['CamlAttribute', ':key:: >\n'
                        + '  content'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '>'],
        ['CamlValue',     'content'],
      ],
    }));

    it('literal (|) indicator is a marker (CamlMark)', testPairs({
      mkdn: ':key:: |\n'
          + '  content\n',
      tags: [
        ['Document',      ':key:: |\n'
                        + '  content\n'],
        ['CamlAttribute', ':key:: |\n'
                        + '  content'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '|'],
        ['CamlValue',     'content'],
      ],
    }));

    it('folded strip (>-) indicator is a marker (CamlMark)', testPairs({
      mkdn: ':key:: >-\n'
          + '  content\n',
      tags: [
        ['Document',      ':key:: >-\n'
                        + '  content\n'],
        ['CamlAttribute', ':key:: >-\n'
                        + '  content'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '>-'],
        ['CamlValue',     'content'],
      ],
    }));

    it('folded keep (>+) indicator is a marker (CamlMark)', testPairs({
      mkdn: ':key:: >+\n'
          + '  content\n',
      tags: [
        ['Document',      ':key:: >+\n'
                        + '  content\n'],
        ['CamlAttribute', ':key:: >+\n'
                        + '  content'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '>+'],
        ['CamlValue',     'content'],
      ],
    }));

    it('literal strip (|-) indicator is a marker (CamlMark)', testPairs({
      mkdn: ':key:: |-\n'
          + '  content\n',
      tags: [
        ['Document',      ':key:: |-\n'
                        + '  content\n'],
        ['CamlAttribute', ':key:: |-\n'
                        + '  content'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '|-'],
        ['CamlValue',     'content'],
      ],
    }));

    it('literal keep (|+) indicator is a marker (CamlMark)', testPairs({
      mkdn: ':key:: |+\n'
          + '  content\n',
      tags: [
        ['Document',      ':key:: |+\n'
                        + '  content\n'],
        ['CamlAttribute', ':key:: |+\n'
                        + '  content'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '|+'],
        ['CamlValue',     'content'],
      ],
    }));

    it('indented content lines are CamlValue (indicator excluded)', testPairs({
      mkdn: ':key:: >\n'
          + '  line one\n'
          + '  line two\n',
      tags: [
        ['Document',      ':key:: >\n'
                        + '  line one\n'
                        + '  line two\n'],
        ['CamlAttribute', ':key:: >\n'
                        + '  line one\n'
                        + '  line two'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '>'],
        ['CamlValue',     'line one'],
        ['CamlValue',     'line two'],
      ],
    }));

    it('a blank line inside the block does NOT terminate it', testPairs({
      mkdn: ':key:: >\n'
          + '  line one\n'
          + '\n'
          + '  line two\n',
      tags: [
        ['Document',      ':key:: >\n'
                        + '  line one\n'
                        + '\n'
                        + '  line two\n'],
        ['CamlAttribute', ':key:: >\n'
                        + '  line one\n'
                        + '\n'
                        + '  line two'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlMark',      '>'],
        ['CamlValue',     'line one'],
        ['CamlValue',     'line two'],
      ],
    }));

    it('a `>` with same-line content is a plain value, not a block indicator', testPairs({
      mkdn: ':key:: > not a block\n',
      tags: [
        ['Document',      ':key:: > not a block\n'],
        ['CamlAttribute', ':key:: > not a block'],
        ['CamlMark',      ':'],
        ['CamlKey',       'key'],
        ['CamlMark',      '::'],
        ['CamlValue',     '> not a block'],
      ],
    }));

  });

  describe('lists (plain / non-wiki)', () => {

    it('mixed bullet types (-, +, *) each parse as a value; bullets are MARKS', testPairs({
      // the bullet is a structural MARKER (grey, like `:` / `::` and wikiref
      // brackets), NOT part of the value
      mkdn: ': tags ::\n'
          + '- a\n'
          + '+ b\n'
          + '* c',
      tags: [
        ['Document',      ': tags ::\n'
                        + '- a\n'
                        + '+ b\n'
                        + '* c'],
        ['CamlAttribute', ': tags ::\n'
                        + '- a\n'
                        + '+ b\n'
                        + '* c'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlMark',      '-'],
        ['CamlValue',     'a'],
        ['CamlMark',      '+'],
        ['CamlValue',     'b'],
        ['CamlMark',      '*'],
        ['CamlValue',     'c'],
      ],
    }));

    it('backslash-escaped \\:: stays in the value (no second marker)', testPairs({
      mkdn: ': title :: a \\:: b',
      tags: [
        ['Document',      ': title :: a \\:: b'],
        ['CamlAttribute', ': title :: a \\:: b'],
        ['CamlMark',      ':'],
        ['CamlKey',       'title'],
        ['CamlMark',      '::'],
        ['CamlValue',     'a \\:: b'],
      ],
    }));

    // a plain comma value is a list: a CamlValue per item + a CamlComma per
    // separator (parity with the wiki-value branch + caml-mkdn's comma-list scan).
    it('comma-separated list → a CamlValue per item + a CamlComma per separator', testPairs({
      mkdn: ': tags :: a, b, c',
      tags: [
        ['Document',      ': tags :: a, b, c'],
        ['CamlAttribute', ': tags :: a, b, c'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlValue',     'a'],
        ['CamlComma',     ','],
        ['CamlValue',     'b'],
        ['CamlComma',     ','],
        ['CamlValue',     'c'],
      ],
    }));

  });

  describe('not CAML', () => {

    it('regular paragraph', testNoNode({ mkdn: 'Just a paragraph.', name: 'CamlAttribute' }));

    it('YAML single colon key: value', testNoNode({ mkdn: 'key: value', name: 'CamlAttribute' }));

    it('markdown heading', testNoNode({ mkdn: '# Heading', name: 'CamlAttribute' }));

    it('markdown link', testNoNode({ mkdn: '[text](url)', name: 'CamlAttribute' }));

  });

  describe('enable toggle', () => {

    it('attrs.enable: false disables CAML', () => {
      const nodes = parseNodes(': title :: value', { attrs: { enable: false } });
      assert.strictEqual(findNode(nodes, 'CamlAttribute'), undefined);
    });

  });

});
