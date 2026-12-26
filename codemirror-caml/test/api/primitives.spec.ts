import assert from 'node:assert/strict';

import { EditorState } from '@codemirror/state';
import type { Range } from '@codemirror/state';
import type { Decoration } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import type { SyntaxNodeRef, Tree } from '@lezer/common';

import * as camlParser from '@wikibonsai/lezer-caml';

import { camlAttributeConceal, camlDecorations, CAML_NODE_CLASS } from '../../src/index';


/** [from, to, kind]: kind is 'conceal', or the mark's class with its style in parens */
type Pushed = [number, number, string];

/** the call shape camlDecorations has and camlAttributeConceal takes once `revealed` is bound */
type Primitive = (
  state: EditorState,
  node: SyntaxNodeRef,
  push: (deco: Range<Decoration>) => void,
) => void;

interface DecorationsCase {
  doc: string;
  pushed: Pushed[];
}

interface ConcealCase {
  doc: string;
  /** the 1-based line numbers that show raw syntax */
  revealed: number[];
  pushed: Pushed[];
}

function kindOf(deco: Decoration): string {
  if (!deco.spec.class) { return 'conceal'; }
  if (!deco.spec.attributes) { return deco.spec.class; }
  return `${deco.spec.class} (${deco.spec.attributes.style})`;
}

/** walk the whole parse of `doc` and collect what `primitive` pushes for each node */
function pushedOver(doc: string, primitive: Primitive): Pushed[] {
  const state: EditorState = EditorState.create({
    doc,
    extensions: [markdown({ extensions: [camlParser.caml()] })],
  });
  const tree: Tree | null = ensureSyntaxTree(state, state.doc.length, 10000);
  assert.ok(tree);
  const pushed: Pushed[] = [];
  const push = (deco: Range<Decoration>): void => {
    pushed.push([deco.from, deco.to, kindOf(deco.value)]);
  };
  tree.iterate({ enter: (node: SyntaxNodeRef): void => { primitive(state, node, push); } });
  return pushed;
}

describe('per-node primitives', () => {

  describe('CAML_NODE_CLASS', () => {

    it('maps CamlKey to its semantic class and nothing else', () => {
      assert.deepStrictEqual(CAML_NODE_CLASS, { CamlKey: 'cm-caml-key' });
    });

  });

  describe('camlDecorations', () => {

    const testDecorations = (params: DecorationsCase) => (): void => {
      assert.deepStrictEqual(pushedOver(params.doc, camlDecorations), params.pushed);
    };

    it('pushes the semantic class and the key slug class for a key', testDecorations({
      doc: ': title :: v',
      pushed: [
        [2, 7, 'cm-caml-key'],
        [2, 7, 'key__title'],
      ],
    }));

    it('slugs a multi-word key with a dash', testDecorations({
      doc: ': my key :: v',
      pushed: [
        [2, 8, 'cm-caml-key'],
        [2, 8, 'key__my-key'],
      ],
    }));

    it('pushes no slug class for a key whose slug is empty', testDecorations({
      doc: ': # :: v',
      pushed: [
        [2, 3, 'cm-caml-key'],
      ],
    }));

    it('pushes nothing for a doc with no attrs', testDecorations({
      doc: 'plain text',
      pushed: [],
    }));

  });

  describe('camlAttributeConceal', () => {

    const testConceal = (params: ConcealCase) => (): void => {
      const revealed: Set<number> = new Set(params.revealed);
      const conceal: Primitive = (state, node, push): void => {
        camlAttributeConceal(state, revealed, node, push);
      };
      assert.deepStrictEqual(pushedOver(params.doc, conceal), params.pushed);
    };

    it('conceals the prefix and separator and aligns the key', testConceal({
      doc: ': k :: v',
      revealed: [],
      pushed: [
        [0, 2, 'conceal'],
        [2, 3, 'cm-live-caml-key (min-width: 3ch)'],
        [3, 7, 'conceal'],
      ],
    }));

    it('has no prefix to conceal on an unprefixed key', testConceal({
      doc: 'k :: v',
      revealed: [],
      pushed: [
        [0, 1, 'cm-live-caml-key (min-width: 3ch)'],
        [1, 5, 'conceal'],
      ],
    }));

    it('pushes nothing for a revealed line', testConceal({
      doc: ': k :: v',
      revealed: [1],
      pushed: [],
    }));

    it('sizes every key in a block to the longest key', testConceal({
      doc: ': a :: x\n'
         + ': bbb :: y',
      revealed: [],
      pushed: [
        [0, 2, 'conceal'],
        [2, 3, 'cm-live-caml-key (min-width: 5ch)'],
        [3, 7, 'conceal'],
        [9, 11, 'conceal'],
        [11, 14, 'cm-live-caml-key (min-width: 5ch)'],
        [14, 18, 'conceal'],
      ],
    }));

  });

});
