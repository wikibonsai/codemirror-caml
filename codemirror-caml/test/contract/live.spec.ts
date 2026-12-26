import assert from 'node:assert/strict';

import { EditorSelection, EditorState } from '@codemirror/state';
import type { Extension, SelectionRange } from '@codemirror/state';
import type { Decoration } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';

import * as camlParser from '@wikibonsai/lezer-caml';
import * as lezerWikirefs from '@wikibonsai/lezer-wikirefs';

import { camlLive, camlLiveField } from '../../src/index';


/** [from, to, kind]: kind is 'conceal', or the mark's class with its style in parens */
type Span = [number, number, string];

interface ContractCase {
  doc: string;
  /** selection ranges as [anchor, head]; default: a cursor at 0 */
  ranges?: [number, number][];
  /** the grammar: caml (default), caml with lezer-wikirefs, or plain markdown */
  grammar?: 'caml' | 'caml+wikirefs' | 'markdown';
  /** every decoration of the field, sorted by from, to, kind */
  spans: Span[];
  /** the doc with every conceal removed */
  visible: string;
}

/* eslint-disable @stylistic/max-len */
/** one row per grammar a case can mount */
const GRAMMARS: Record<'caml' | 'caml+wikirefs' | 'markdown', () => Extension> = {
  'caml':          () => markdown({ extensions: [camlParser.caml()] }),
  'caml+wikirefs': () => markdown({ extensions: [camlParser.caml(), lezerWikirefs.wikirefs({ attrs: { enable: false } })] }),
  'markdown':      () => markdown(),
};
/* eslint-enable @stylistic/max-len */

function kindOf(deco: Decoration): string {
  if (!deco.spec.class) { return 'conceal'; }
  if (!deco.spec.attributes) { return deco.spec.class; }
  return `${deco.spec.class} (${deco.spec.attributes.style})`;
}

describe('contract: camlLive() in an editor state', () => {

  const testLive = (params: ContractCase) => (): void => {
    const grammar: Extension = GRAMMARS[params.grammar ?? 'caml']();
    const toRange = ([anchor, head]: [number, number]): SelectionRange => {
      return EditorSelection.range(anchor, head);
    };
    const ranges: SelectionRange[] = (params.ranges ?? [[0, 0]]).map(toRange);
    const state: EditorState = EditorState.create({
      doc: params.doc,
      selection: EditorSelection.create(ranges),
      extensions: [grammar, camlLive(), EditorState.allowMultipleSelections.of(true)],
    });
    const spans: Span[] = [];
    state.field(camlLiveField).between(
      0,
      state.doc.length,
      (from: number, to: number, deco: Decoration) => {
        spans.push([from, to, kindOf(deco)]);
      },
    );
    spans.sort((a: Span, b: Span) => a[0] - b[0] || a[1] - b[1] || a[2].localeCompare(b[2]));
    let visible: string = '';
    let pos: number = 0;
    for (const [from, to] of spans.filter((s: Span) => s[2] === 'conceal')) {
      if (from > pos) { visible += state.doc.sliceString(pos, from); }
      pos = Math.max(pos, to);
    }
    visible += state.doc.sliceString(pos);
    assert.deepStrictEqual({ spans, visible }, { spans: params.spans, visible: params.visible });
  };

  describe('success', () => {

    it('a note with an attr block: plumbing concealed, keys aligned and classed', testLive({
      doc: '# Note\n'
         + '\n'
         + ': id :: 42\n'
         + ': subtitle :: yes\n'
         + '\n'
         + 'Body.',
      spans: [
        [8, 10, 'conceal'],
        [10, 12, 'cm-caml-key'],
        [10, 12, 'cm-live-caml-key (min-width: 10ch)'],
        [10, 12, 'key__id'],
        [12, 16, 'conceal'],
        [19, 21, 'conceal'],
        [21, 29, 'cm-caml-key'],
        [21, 29, 'cm-live-caml-key (min-width: 10ch)'],
        [21, 29, 'key__subtitle'],
        [29, 33, 'conceal'],
      ],
      visible: '# Note\n'
             + '\n'
             + 'id42\n'
             + 'subtitleyes\n'
             + '\n'
             + 'Body.',
    }));

    it('an unprefixed attr conceals only its separator', testLive({
      doc: 'x\n'
         + '\n'
         + 'title :: A',
      spans: [
        [3, 8, 'cm-caml-key'],
        [3, 8, 'cm-live-caml-key (min-width: 7ch)'],
        [3, 8, 'key__title'],
        [8, 12, 'conceal'],
      ],
      visible: 'x\n'
             + '\n'
             + 'titleA',
    }));

    it('a wikiref value stays visible with lezer-wikirefs loaded', testLive({
      doc: 'x\n'
         + '\n'
         + ': up :: [[ref]]',
      grammar: 'caml+wikirefs',
      spans: [
        [3, 5, 'conceal'],
        [5, 7, 'cm-caml-key'],
        [5, 7, 'cm-live-caml-key (min-width: 4ch)'],
        [5, 7, 'key__up'],
        [7, 11, 'conceal'],
      ],
      visible: 'x\n'
             + '\n'
             + 'up[[ref]]',
    }));

    it('a list-valued key conceals its separator and leaves the list items', testLive({
      doc: 'x\n'
         + '\n'
         + ': tags ::\n'
         + '- a\n'
         + '- b',
      spans: [
        [3, 5, 'conceal'],
        [5, 9, 'cm-caml-key'],
        [5, 9, 'cm-live-caml-key (min-width: 6ch)'],
        [5, 9, 'key__tags'],
        [9, 12, 'conceal'],
      ],
      visible: 'x\n'
             + '\n'
             + 'tags\n'
             + '- a\n'
             + '- b',
    }));

  });

  describe('edge', () => {

    it('a cursor on an attr line reveals that line and keeps its classes', testLive({
      doc: '# Note\n'
         + '\n'
         + ': id :: 42\n'
         + ': subtitle :: yes\n'
         + '\n'
         + 'Body.',
      ranges: [[11, 11]],
      spans: [
        [10, 12, 'cm-caml-key'],
        [10, 12, 'key__id'],
        [19, 21, 'conceal'],
        [21, 29, 'cm-caml-key'],
        [21, 29, 'cm-live-caml-key (min-width: 10ch)'],
        [21, 29, 'key__subtitle'],
        [29, 33, 'conceal'],
      ],
      visible: '# Note\n'
             + '\n'
             + ': id :: 42\n'
             + 'subtitleyes\n'
             + '\n'
             + 'Body.',
    }));

    it('each cursor of a multi-cursor selection reveals its own line', testLive({
      doc: 'x\n'
         + '\n'
         + ': a :: 1\n'
         + ': bb :: 2\n'
         + ': ccc :: 3',
      ranges: [[2, 2], [18, 18]],
      spans: [
        [3, 5, 'conceal'],
        [5, 6, 'cm-caml-key'],
        [5, 6, 'cm-live-caml-key (min-width: 5ch)'],
        [5, 6, 'key__a'],
        [6, 10, 'conceal'],
        [14, 16, 'cm-caml-key'],
        [14, 16, 'key__bb'],
        [22, 24, 'conceal'],
        [24, 27, 'cm-caml-key'],
        [24, 27, 'cm-live-caml-key (min-width: 5ch)'],
        [24, 27, 'key__ccc'],
        [27, 31, 'conceal'],
      ],
      visible: 'x\n'
             + '\n'
             + 'a1\n'
             + ': bb :: 2\n'
             + 'ccc3',
    }));

    it('a selection across lines reveals every line it touches', testLive({
      doc: 'x\n'
         + '\n'
         + ': a :: 1\n'
         + ': bb :: 2\n'
         + ': ccc :: 3',
      ranges: [[5, 15]],
      spans: [
        [5, 6, 'cm-caml-key'],
        [5, 6, 'key__a'],
        [14, 16, 'cm-caml-key'],
        [14, 16, 'key__bb'],
        [22, 24, 'conceal'],
        [24, 27, 'cm-caml-key'],
        [24, 27, 'cm-live-caml-key (min-width: 5ch)'],
        [24, 27, 'key__ccc'],
        [27, 31, 'conceal'],
      ],
      visible: 'x\n'
             + '\n'
             + ': a :: 1\n'
             + ': bb :: 2\n'
             + 'ccc3',
    }));

    it('blocks split by a blank line align their keys separately', testLive({
      doc: 'x\n'
         + '\n'
         + ': a :: 1\n'
         + '\n'
         + ': bbbb :: 2',
      spans: [
        [3, 5, 'conceal'],
        [5, 6, 'cm-caml-key'],
        [5, 6, 'cm-live-caml-key (min-width: 3ch)'],
        [5, 6, 'key__a'],
        [6, 10, 'conceal'],
        [13, 15, 'conceal'],
        [15, 19, 'cm-caml-key'],
        [15, 19, 'cm-live-caml-key (min-width: 6ch)'],
        [15, 19, 'key__bbbb'],
        [19, 23, 'conceal'],
      ],
      visible: 'x\n'
             + '\n'
             + 'a1\n'
             + '\n'
             + 'bbbb2',
    }));

    it('a doc with no attrs gets no decorations', testLive({
      doc: 'plain text',
      spans: [],
      visible: 'plain text',
    }));

    it('without the lezer-caml grammar an attr line gets no decorations', testLive({
      doc: 'x\n'
         + '\n'
         + ': k :: v',
      grammar: 'markdown',
      spans: [],
      visible: 'x\n'
             + '\n'
             + ': k :: v',
    }));

  });

});
