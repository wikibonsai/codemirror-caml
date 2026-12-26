import { testNoNode, testPairs } from './util';


describe('caml', () => {

  describe('top-level only', () => {

    it('leaves an attr inside a blockquote as a paragraph', testPairs({
      mkdn: '> : k :: v',
      tags: [
        ['Document',   '> : k :: v'],
        ['Blockquote', '> : k :: v'],
        ['QuoteMark',  '>'],
        ['Paragraph',  ': k :: v'],
      ],
    }));

    it('leaves an attr inside a list item as a paragraph', testPairs({
      mkdn: '- : k :: v',
      tags: [
        ['Document',   '- : k :: v'],
        ['BulletList', '- : k :: v'],
        ['ListItem',   '- : k :: v'],
        ['ListMark',   '-'],
        ['Paragraph',  ': k :: v'],
      ],
    }));

  });

  describe('interrupts an open paragraph', () => {

    it('an attr line right after a paragraph line starts its own attr', testPairs({
      mkdn: 'para\n'
          + ': k :: v',
      tags: [
        ['Document',      'para\n'
                        + ': k :: v'],
        ['Paragraph',     'para'],
        ['CamlAttribute', ': k :: v'],
        ['CamlMark',      ':'],
        ['CamlKey',       'k'],
        ['CamlMark',      '::'],
        ['CamlValue',     'v'],
      ],
    }));

    it(
      'an attr line right after a list item is a top-level attr, not a lazy continuation',
      testPairs({
        mkdn: '- item\n'
            + ': k :: v',
        tags: [
          ['Document',      '- item\n'
                          + ': k :: v'],
          ['BulletList',    '- item'],
          ['ListItem',      '- item'],
          ['ListMark',      '-'],
          ['Paragraph',     'item'],
          ['CamlAttribute', ': k :: v'],
          ['CamlMark',      ':'],
          ['CamlKey',       'k'],
          ['CamlMark',      '::'],
          ['CamlValue',     'v'],
        ],
      }),
    );

  });

  describe('raw HTML is text', () => {

    it('an attr line below a tag alone on a line is an attr', testPairs({
      mkdn: '<tag>\n'
          + ': k :: [[x]]\n',
      tags: [
        ['Document',      '<tag>\n'
                        +   ': k :: [[x]]\n'],
        ['Paragraph',     '<tag>'],
        ['CamlAttribute', ': k :: [[x]]'],
        ['CamlMark',      ':'],
        ['CamlKey',       'k'],
        ['CamlMark',      '::'],
        ['Link',          '[x]'],
        ['LinkMark',      '['],
        ['LinkMark',      ']'],
      ],
    }));

    it('an attr line below a div tag is an attr', testPairs({
      mkdn: '<div>\n'
          + ': k :: v\n',
      tags: [
        ['Document',      '<div>\n'
                        +   ': k :: v\n'],
        ['Paragraph',     '<div>'],
        ['CamlAttribute', ': k :: v'],
        ['CamlMark',      ':'],
        ['CamlKey',       'k'],
        ['CamlMark',      '::'],
        ['CamlValue',     'v'],
      ],
    }));

  });

  describe('value spacing', () => {

    it('declines a value that starts two spaces after the separator', testNoNode({
      mkdn: ': k ::  v',
      name: 'CamlAttribute',
    }));

  });

  describe('comma lists', () => {

    it('marks both commas of an empty item and gives the empty item no value', testPairs({
      mkdn: ': t :: a,,b',
      tags: [
        ['Document',      ': t :: a,,b'],
        ['CamlAttribute', ': t :: a,,b'],
        ['CamlMark',      ':'],
        ['CamlKey',       't'],
        ['CamlMark',      '::'],
        ['CamlValue',     'a'],
        ['CamlComma',     ','],
        ['CamlComma',     ','],
        ['CamlValue',     'b'],
      ],
    }));

    it('marks a trailing comma with no value after it', testPairs({
      mkdn: ': t :: a,',
      tags: [
        ['Document',      ': t :: a,'],
        ['CamlAttribute', ': t :: a,'],
        ['CamlMark',      ':'],
        ['CamlKey',       't'],
        ['CamlMark',      '::'],
        ['CamlValue',     'a'],
        ['CamlComma',     ','],
      ],
    }));

    it('marks both commas of an empty item between refs', testPairs({
      mkdn: ': t :: [[a]],,[[b]]',
      tags: [
        ['Document',      ': t :: [[a]],,[[b]]'],
        ['CamlAttribute', ': t :: [[a]],,[[b]]'],
        ['CamlMark',      ':'],
        ['CamlKey',       't'],
        ['CamlMark',      '::'],
        ['Link',          '[a]'],
        ['LinkMark',      '['],
        ['LinkMark',      ']'],
        ['CamlComma',     ','],
        ['CamlComma',     ','],
        ['Link',          '[b]'],
        ['LinkMark',      '['],
        ['LinkMark',      ']'],
      ],
    }));

    it('keeps a quoted comma inside its value', testPairs({
      mkdn: ': k :: "a, b", c',
      tags: [
        ['Document',      ': k :: "a, b", c'],
        ['CamlAttribute', ': k :: "a, b", c'],
        ['CamlMark',      ':'],
        ['CamlKey',       'k'],
        ['CamlMark',      '::'],
        ['CamlValue',     '"a, b"'],
        ['CamlComma',     ','],
        ['CamlValue',     'c'],
      ],
    }));

  });

  describe('continuation lines', () => {

    it("ends an empty key's list at a whitespace-only line; the next list is markdown", testPairs({
      mkdn: ': tags ::\n'
          + '  \n'
          + '- a',
      tags: [
        ['Document',      ': tags ::\n'
                        + '  \n'
                        + '- a'],
        ['CamlAttribute', ': tags ::\n'
                        + '  '],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['BulletList',    '- a'],
        ['ListItem',      '- a'],
        ['ListMark',      '-'],
        ['Paragraph',     'a'],
      ],
    }));

    it("ends an empty key's list at a bullet with no text; those lines are markdown", testPairs({
      mkdn: ': tags ::\n'
          + '- \n'
          + '- a',
      tags: [
        ['Document',      ': tags ::\n'
                        + '- \n'
                        + '- a'],
        ['CamlAttribute', ': tags ::'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['BulletList',    '- \n'
                        + '- a'],
        ['ListItem',      '- '],
        ['ListMark',      '-'],
        ['ListItem',      '- a'],
        ['ListMark',      '-'],
        ['Paragraph',     'a'],
      ],
    }));

    it('marks the bullet of a list item holding only spaces and gives it no value', testPairs({
      mkdn: ': tags ::\n'
          + '-  \n'
          + '- a',
      tags: [
        ['Document',      ': tags ::\n'
                        + '-  \n'
                        + '- a'],
        ['CamlAttribute', ': tags ::\n'
                        + '-  \n'
                        + '- a'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlMark',      '-'],
        ['CamlMark',      '-'],
        ['CamlValue',     'a'],
      ],
    }));

    it('leaves a bullet followed by a tab to markdown', testPairs({
      mkdn: ': tags ::\n'
          + '-\tx',
      tags: [
        ['Document',      ': tags ::\n'
                        + '-\tx'],
        ['CamlAttribute', ': tags ::'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['BulletList',    '-\tx'],
        ['ListItem',      '-\tx'],
        ['ListMark',      '-'],
        ['Paragraph',     'x'],
      ],
    }));

    it('leaves a list to markdown when two spaces follow the separator of its key', testPairs({
      mkdn: ': tags ::  \n'
          + '- a',
      tags: [
        ['Document',      ': tags ::  \n'
                        + '- a'],
        ['CamlAttribute', ': tags ::  '],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['BulletList',    '- a'],
        ['ListItem',      '- a'],
        ['ListMark',      '-'],
        ['Paragraph',     'a'],
      ],
    }));

    it('makes each indented plain line after an empty key a value', testPairs({
      mkdn: ': note ::\n'
          + '  some text\n'
          + '  more',
      tags: [
        ['Document',      ': note ::\n'
                        + '  some text\n'
                        + '  more'],
        ['CamlAttribute', ': note ::\n'
                        + '  some text\n'
                        + '  more'],
        ['CamlMark',      ':'],
        ['CamlKey',       'note'],
        ['CamlMark',      '::'],
        ['CamlValue',     'some text'],
        ['CamlValue',     'more'],
      ],
    }));

    it(
      'marks the bullet and indicator of a block-scalar list item; its indented lines are values',
      testPairs({
        mkdn: ': k ::\n'
            + '- |\n'
            + '  x\n'
            + '  y\n'
            + '- z',
        tags: [
          ['Document',      ': k ::\n'
                          + '- |\n'
                          + '  x\n'
                          + '  y\n'
                          + '- z'],
          ['CamlAttribute', ': k ::\n'
                          + '- |\n'
                          + '  x\n'
                          + '  y\n'
                          + '- z'],
          ['CamlMark',      ':'],
          ['CamlKey',       'k'],
          ['CamlMark',      '::'],
          ['CamlMark',      '-'],
          ['CamlMark',      '|'],
          ['CamlValue',     'x'],
          ['CamlValue',     'y'],
          ['CamlMark',      '-'],
          ['CamlValue',     'z'],
        ],
      }),
    );

    it('releases a flush-left list after a key with an inline value', testPairs({
      mkdn: ': a :: b\n'
          + '- c',
      tags: [
        ['Document',      ': a :: b\n'
                        + '- c'],
        ['CamlAttribute', ': a :: b'],
        ['CamlMark',      ':'],
        ['CamlKey',       'a'],
        ['CamlMark',      '::'],
        ['CamlValue',     'b'],
        ['BulletList',    '- c'],
        ['ListItem',      '- c'],
        ['ListMark',      '-'],
        ['Paragraph',     'c'],
      ],
    }));

    it('makes an indented bullet line after an inline value a plain value', testPairs({
      mkdn: ': a :: b\n'
          + '  - c',
      tags: [
        ['Document',      ': a :: b\n'
                        + '  - c'],
        ['CamlAttribute', ': a :: b\n'
                        + '  - c'],
        ['CamlMark',      ':'],
        ['CamlKey',       'a'],
        ['CamlMark',      '::'],
        ['CamlValue',     'b'],
        ['CamlValue',     '- c'],
      ],
    }));

    it('makes an indented plain line after a list item a value', testPairs({
      mkdn: ': tags ::\n'
          + '- a\n'
          + '  b',
      tags: [
        ['Document',      ': tags ::\n'
                        + '- a\n'
                        + '  b'],
        ['CamlAttribute', ': tags ::\n'
                        + '- a\n'
                        + '  b'],
        ['CamlMark',      ':'],
        ['CamlKey',       'tags'],
        ['CamlMark',      '::'],
        ['CamlMark',      '-'],
        ['CamlValue',     'a'],
        ['CamlValue',     'b'],
      ],
    }));

  });

  describe('block boundaries', () => {

    it('starts a new attr block at a block-scalar line that follows an inline attr', testPairs({
      mkdn: ': a :: b\n'
          + ': c :: |\n'
          + '  x',
      tags: [
        ['Document',      ': a :: b\n'
                        + ': c :: |\n'
                        + '  x'],
        ['CamlAttribute', ': a :: b'],
        ['CamlMark',      ':'],
        ['CamlKey',       'a'],
        ['CamlMark',      '::'],
        ['CamlValue',     'b'],
        ['CamlAttribute', ': c :: |\n'
                        + '  x'],
        ['CamlMark',      ':'],
        ['CamlKey',       'c'],
        ['CamlMark',      '::'],
        ['CamlMark',      '|'],
        ['CamlValue',     'x'],
      ],
    }));

    it('ends a block scalar before trailing blank lines and an unindented line', testPairs({
      mkdn: ': c :: |\n'
          + '  x\n'
          + '\n'
          + '\n'
          + 'after',
      tags: [
        ['Document',      ': c :: |\n'
                        + '  x\n'
                        + '\n'
                        + '\n'
                        + 'after'],
        ['CamlAttribute', ': c :: |\n'
                        + '  x'],
        ['CamlMark',      ':'],
        ['CamlKey',       'c'],
        ['CamlMark',      '::'],
        ['CamlMark',      '|'],
        ['CamlValue',     'x'],
        ['Paragraph',     'after'],
      ],
    }));

    it('splits attrs separated by a blank line into two blocks', testPairs({
      mkdn: ': k :: v\n'
          + '\n'
          + ': j :: w',
      tags: [
        ['Document',      ': k :: v\n'
                        + '\n'
                        + ': j :: w'],
        ['CamlAttribute', ': k :: v'],
        ['CamlMark',      ':'],
        ['CamlKey',       'k'],
        ['CamlMark',      '::'],
        ['CamlValue',     'v'],
        ['CamlAttribute', ': j :: w'],
        ['CamlMark',      ':'],
        ['CamlKey',       'j'],
        ['CamlMark',      '::'],
        ['CamlValue',     'w'],
      ],
    }));

  });

});
