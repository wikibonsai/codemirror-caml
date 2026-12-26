import assert from 'node:assert/strict';

import { EditorState } from '@codemirror/state';
import type { TransactionSpec } from '@codemirror/state';
import type { DecorationSet } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';

import * as camlParser from '@wikibonsai/lezer-caml';

import { camlLive, camlLiveField } from '../../src/index';


interface UpdateCase {
  /** the cursor before the transaction */
  anchor: number;
  tr: TransactionSpec;
  /** whether the field holds a new set after the transaction */
  rebuilt: boolean;
  /** the conceal count of the set after the transaction */
  conceals: number;
}

const DOC: string = 'x\n'
                  + '\n'
                  + ': k :: v';

function stateAt(anchor: number): EditorState {
  return EditorState.create({
    doc: DOC,
    selection: { anchor },
    extensions: [markdown({ extensions: [camlParser.caml()] }), camlLive()],
  });
}

function concealCount(set: DecorationSet): number {
  let count: number = 0;
  set.between(0, Number.MAX_SAFE_INTEGER, (_from: number, _to: number, deco) => {
    if (!deco.spec.class) { count++; }
  });
  return count;
}

function testUpdate(params: UpdateCase): () => void {
  return (): void => {
    const before: EditorState = stateAt(params.anchor);
    const after: EditorState = before.update(params.tr).state;
    const set: DecorationSet = after.field(camlLiveField);
    assert.deepStrictEqual(
      { rebuilt: set !== before.field(camlLiveField), conceals: concealCount(set) },
      { rebuilt: params.rebuilt, conceals: params.conceals },
    );
  };
}

describe('camlLiveField', () => {

  describe('update', () => {

    it('rebuilds when the doc changes', testUpdate({
      anchor: 0,
      tr: { changes: { from: 5, to: 6, insert: 'key' } },
      rebuilt: true,
      conceals: 2,
    }));

    it('rebuilds and reveals when the selection moves onto the attr line', testUpdate({
      anchor: 0,
      tr: { selection: { anchor: 6 } },
      rebuilt: true,
      conceals: 0,
    }));

    it('keeps the same set when neither the doc nor the selection changes', testUpdate({
      anchor: 0,
      tr: {},
      rebuilt: false,
      conceals: 2,
    }));

    it('keeps the same set when the selection is set to where it already is', testUpdate({
      anchor: 0,
      tr: { selection: { anchor: 0 } },
      rebuilt: false,
      conceals: 2,
    }));

  });

});
