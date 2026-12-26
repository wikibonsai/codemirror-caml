import assert from 'node:assert/strict';
import { parseNodes } from './util';


/** `attrs`: every (key, value) addAttr call, in order */
function testAddAttr(params: { mkdn: string; attrs: [string, string][] }): () => void {
  return (): void => {
    const attrs: [string, string][] = [];
    parseNodes(params.mkdn, { addAttr: (k: string, v: string) => attrs.push([k, v]) });
    assert.deepStrictEqual(attrs, params.attrs);
  };
}

describe('caml', () => {

  describe('metadata callbacks', () => {

    it('fires addAttr for each attribute', testAddAttr({
      mkdn: ': title :: My Note',
      attrs: [['title', 'My Note']],
    }));

    it('fires addAttr for multiple attrs', () => {
      const attrs: [string, string][] = [];
      const mkdn: string = ': title :: Note\n'
                         + ': tags :: foo';
      parseNodes(mkdn, { addAttr: (k: string, v: string) => attrs.push([k, v]) });
      assert.strictEqual(attrs.length, 2);
    });

    it('fires addAttr(key, target) for a wikiref value (caml owns the attr)', testAddAttr({
      mkdn: ': author :: [[someone]]',
      attrs: [['author', 'someone']],
    }));

    // the KEY THREADS through mkdn-list continuation items: a list item belongs
    // to the key that opened it, not to an anonymous '' key
    it('threads the key through mkdn-list items', testAddAttr({
      mkdn: ': tags ::\n'
          + '- foo\n'
          + '- bar',
      attrs: [['tags', 'foo'], ['tags', 'bar']],
    }));

    it('threads the key through wiki list items', testAddAttr({
      mkdn: ': step ::\n'
          + '- [[a]]\n'
          + '- [[b]]',
      attrs: [['step', 'a'], ['step', 'b']],
    }));

    // CONSECUTIVE attrs re-thread: each new caml line rebinds the current key
    it('rebinds the key at each new attr line (consecutive wiki lists)', testAddAttr({
      mkdn: ': stage ::\n'
          + '- [[x]]\n'
          + ': step  ::\n'
          + '- [[y]]\n'
          + '- [[z]]',
      attrs: [['stage', 'x'], ['step', 'y'], ['step', 'z']],
    }));

    // empty value: an attr with no list items reports one '' value (resolves to null)
    it('fires addAttr(key, \'\') for an empty value', testAddAttr({
      mkdn: ': tags ::',
      attrs: [['tags', '']],
    }));

    it('fires addAttr(key, \'\') for an empty value before another attr', testAddAttr({
      mkdn: ':empty::\n'
          + ':other::value',
      attrs: [['empty', ''], ['other', 'value']],
    }));

    it('fires addAttr(key, \'\') for an empty value before a thematic break', testAddAttr({
      mkdn: ':empty::\n'
          + '---',
      attrs: [['empty', '']],
    }));

    it('does not fire an empty value when list items follow', testAddAttr({
      mkdn: ':tags::\n'
          + '- a',
      attrs: [['tags', 'a']],
    }));

    // repeated keys stream in document order; consumers merge them per key
    it('reports repeated keys in document order', testAddAttr({
      mkdn: ':tag::a\n'
          + ':other::x\n'
          + ':tag::b',
      attrs: [['tag', 'a'], ['other', 'x'], ['tag', 'b']],
    }));

  });

});
