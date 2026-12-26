/**
 * camlLive(): conceal + key alignment + reveal + classes, asserted against
 * the decoration FIELD directly (no EditorView):
 *  - conceal the `: ` / ` :: ` plumbing on attr lines the selection does
 *    not touch (FULL-LINE reveal rhythm)
 *  - keys column-align: every key in a block becomes a cell sized to the
 *    block's longest key
 *  - plumbing conceal stops at the CamlMark; wikiref values emit no
 *    CamlValue node and must NOT be swallowed
 *  - dual with codemirror-wikirefs: `[[ref]]` values conceal their brackets
 */
import assert from 'node:assert/strict';

import { EditorState } from '@codemirror/state';
import type { Decoration, DecorationSet } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import * as camlParser from '@wikibonsai/lezer-caml';

import { camlLive, camlLiveField, CAML_NODE_CLASS } from '../../src/index';

interface DecoSpan {
  from: number;
  to: number;
  kind: 'conceal' | 'mark';
  class?: string;
  minWidth?: string;
}

function stateWith(doc: string, anchor: number = 0): EditorState {
  return EditorState.create({
    doc,
    selection: { anchor },
    extensions: [markdown({ extensions: [camlParser.caml()] }), camlLive()],
  });
}

function spansOf(state: EditorState, field: any): DecoSpan[] {
  const found: DecoSpan[] = [];
  const set: DecorationSet = state.field(field);
  set.between(0, state.doc.length, (from: number, to: number, deco: Decoration) => {
    found.push({
      from,
      to,
      kind: deco.spec.class ? 'mark' : 'conceal',
      class: deco.spec.class,
      minWidth: deco.spec.attributes?.style,
    });
  });
  return found;
}

const spans = (state: EditorState): DecoSpan[] => spansOf(state, camlLiveField);

function visibleText(state: EditorState, extraConceals: DecoSpan[] = []): string {
  const all: DecoSpan[] = [...spans(state), ...extraConceals];
  const conceals: DecoSpan[] = all.filter((s: DecoSpan) => s.kind === 'conceal');
  let out: string = '';
  let pos: number = 0;
  for (const c of conceals.sort((a: DecoSpan, b: DecoSpan) => a.from - b.from)) {
    if (c.from > pos) { out += state.doc.sliceString(pos, c.from); }
    pos = Math.max(pos, c.to);
  }
  return out + state.doc.sliceString(pos);
}

describe('camlLive: conceal + alignment', () => {

  it('prefixed attr: leading `: ` and ` :: ` plumbing conceal, key and value stay', () => {
    const state: EditorState = stateWith('cursor parks here\n'
                                       + '\n'
                                       + ': title :: A Note\n');
    const visible: string = visibleText(state);
    assert.match(visible, /title/);
    assert.match(visible, /A Note/);
    assert.doesNotMatch(visible, /::/);
    assert.doesNotMatch(visible, /^\s*: /m);
  });

  it('keys in one block align to the longest key', () => {
    const state: EditorState = stateWith('x\n'
                                       + '\n'
                                       + ': id :: 42\n'
                                       + ': subtitle :: yes\n');
    const keyCells: DecoSpan[] = spans(state).filter(
      (s: DecoSpan) => s.class === 'cm-live-caml-key',
    );
    assert.strictEqual(keyCells.length, 2);
    const widths: (string | undefined)[] = keyCells.map((s: DecoSpan) => s.minWidth);
    // 'subtitle' = 8 chars → both cells min-width 10ch
    assert.deepStrictEqual(widths, ['min-width: 10ch', 'min-width: 10ch']);
  });

  it('selection on an attr line reveals that line raw', () => {
    const doc: string = 'x\n'
                      + '\n'
                      + ': id :: 42\n'
                      + ': subtitle :: yes\n';
    const state: EditorState = stateWith(doc, doc.indexOf('id'));
    const concealsOnIdLine: DecoSpan[] = spans(state).filter(
      (s: DecoSpan): boolean => s.kind === 'conceal' && state.doc.lineAt(s.from).number === 3,
    );
    assert.strictEqual(concealsOnIdLine.length, 0);
    // the untouched sibling line stays concealed
    const concealsOnSubtitleLine: DecoSpan[] = spans(state).filter(
      (s: DecoSpan): boolean => s.kind === 'conceal' && state.doc.lineAt(s.from).number === 4,
    );
    assert.ok(concealsOnSubtitleLine.length > 0);
  });

  it('CamlKey wears its semantic class and key__ slug class', () => {
    assert.strictEqual(CAML_NODE_CLASS['CamlKey'], 'cm-caml-key');
    const state: EditorState = stateWith('x\n'
                                       + '\n'
                                       + ': title :: A Note\n');
    const classes: (string | undefined)[] = spans(state).map((s: DecoSpan) => s.class);
    assert.ok(classes.includes('cm-caml-key'));
    assert.ok(classes.includes('key__title'));
  });

});
