/**
 * test utilities — mount lezer markdown extensions in a REAL CodeMirror
 * editor state (@codemirror/lang-markdown + @codemirror/language) and force
 * a full parse. Conformance here exercises the CM mounting path — language
 * wrapper, incremental-parser integration — not bare @lezer/markdown
 */

import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { markdown } from '@codemirror/lang-markdown';
import type { MarkdownExtension } from '@lezer/markdown';
import type { Tree } from '@lezer/common';

/** build an editor state over `text` and force the syntax tree to completion */
export function parseInEditor(text: string, extensions: MarkdownExtension[]): Tree {
  const state: EditorState = EditorState.create({
    doc: text,
    extensions: [markdown({ extensions })],
  });
  const tree: Tree | null = ensureSyntaxTree(state, state.doc.length, 10000);
  if (tree === null) { throw new Error('syntax tree did not complete within timeout'); }
  return tree;
}
