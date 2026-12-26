/**
 * codemirror-caml: CodeMirror 6 live-preview extension for CAML attributes, built on
 * lezer-caml syntax nodes (ONE CamlAttribute node spans a whole contiguous block;
 * wikiref values emit NO CamlValue node). Two layers, exported as pure per-node
 * primitives so a consumer with its own decoration field can call them directly:
 *   - camlDecorations: the CamlKey semantic class + `key__<slug>` token; runs in
 *     every mode, independent of reveal.
 *   - camlAttributeConceal: conceals the `: ` / ` :: ` plumbing and column-aligns keys;
 *     live mode only, gated per line by the passed `revealed` set.
 * camlLive() composes both into one StateField. Reveal rhythm is FULL-LINE: attr
 * lines the selection touches show raw syntax
 */

import { StateField } from '@codemirror/state';
import type { EditorState, Extension, Line, Range } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { SyntaxNode, SyntaxNodeRef, Tree } from '@lezer/common';

import * as twine from '@wikibonsai/twine-utils';
import { NODE } from '@wikibonsai/lezer-caml';

interface ChildSpan {
  name: string;
  from: number;
  to: number;
}

/** parse budget for the doc-wide walk (ms) — typical notes finish in ~1ms */
const PARSE_BUDGET_MS: number = 50;

// node classes

/**
 * semantic DOM classes for caml syntax nodes, so consumer click / hover /
 * context-menu handlers can detect them via `.closest()`. Package-owned:
 * import these constants instead of hand-syncing class strings
 */
export const CAML_NODE_CLASS: Record<string, string> = {
  [NODE.CamlKey]: 'cm-caml-key',
};

// decorations

/** shared empty replace — THE conceal decoration */
const conceal: Decoration = Decoration.replace({});

const camlKeyMark: Decoration = Decoration.mark({ class: 'cm-caml-key' });

const keyTokenMarkCache: Record<string, Decoration> = {};
function keyTokenMark(cls: string): Decoration {
  return (keyTokenMarkCache[cls] ??= Decoration.mark({ class: cls }));
}

const alignMarkCache: Record<number, Decoration> = {};
function alignMark(maxKeyCh: number): Decoration {
  return (alignMarkCache[maxKeyCh] ??= Decoration.mark({
    class: 'cm-live-caml-key',
    attributes: { style: `min-width: ${maxKeyCh + 2}ch` },
  }));
}

// reveal

/** 1-based line numbers any selection range touches — those lines show raw syntax */
function revealedLines(state: EditorState): Set<number> {
  const lines: Set<number> = new Set();
  for (const range of state.selection.ranges) {
    const from: number = state.doc.lineAt(range.from).number;
    const to: number = state.doc.lineAt(range.to).number;
    for (let n: number = from; n <= to; n++) { lines.add(n); }
  }
  return lines;
}

// build

/**
 * conceal the `: ` / ` :: ` plumbing + column-align keys for ONE CamlAttribute node
 * (no-op on any other node), gated PER-LINE by `revealed`. ONE CamlAttribute node
 * spans a whole contiguous block, so every key becomes a cell sized to the block's
 * longest key
 */
export function camlAttributeConceal(
  state: EditorState,
  revealed: Set<number>,
  node: SyntaxNodeRef,
  push: (deco: Range<Decoration>) => void,
): void {
  if (node.name !== NODE.CamlAttribute) { return; }
  const kids: ChildSpan[] = [];
  for (let child: SyntaxNode | null = node.node.firstChild; child; child = child.nextSibling) {
    kids.push({ name: child.name, from: child.from, to: child.to });
  }
  const keySpans: ChildSpan[] = kids.filter((k: ChildSpan) => k.name === NODE.CamlKey);
  if (keySpans.length === 0) { return; }
  const maxKeyCh: number = Math.max(...keySpans.map((k: ChildSpan) => k.to - k.from));
  for (let i: number = 0; i < kids.length; i++) {
    const key: ChildSpan = kids[i];
    if (key.name !== NODE.CamlKey) { continue; }
    const line: Line = state.doc.lineAt(key.from);
    if (revealed.has(line.number)) { continue; }
    // leading `: ` (prefixed; unprefixed keys start the line — nothing to hide)
    const leadFrom: number = Math.max(line.from, node.from);
    if (key.from > leadFrom) { push(conceal.range(leadFrom, key.from)); }
    push(alignMark(maxKeyCh).range(key.from, key.to));
    // plumbing after the key: the ` :: ` separator mark + padding ONLY. wikiref values
    // emit NO CamlValue node, so a to-first-value scan would swallow the whole value.
    let plumbTo: number = key.to;
    for (let j: number = i + 1; j < kids.length; j++) {
      if (kids[j].from >= line.to) { break; }
      if (kids[j].name === NODE.CamlMark) { plumbTo = kids[j].to; break; }
    }
    while (plumbTo < line.to && state.sliceDoc(plumbTo, plumbTo + 1) === ' ') { plumbTo++; }
    if (plumbTo > key.to) { push(conceal.range(key.to, plumbTo)); }
  }
}

/**
 * the CamlKey semantic class (`cm-caml-key`, for click/hover detection) + its
 * `key__<slug>` token class (consumer color rules tint it) for ONE node (no-op
 * on any other). Reveal-INDEPENDENT; a consumer runs this in every mode
 */
export function camlDecorations(
  state: EditorState,
  node: SyntaxNodeRef,
  push: (deco: Range<Decoration>) => void,
): void {
  if (node.name !== NODE.CamlKey || node.to <= node.from) { return; }
  push(camlKeyMark.range(node.from, node.to));
  const slug: string = twine.slugify(state.sliceDoc(node.from, node.to));
  if (slug) {
    push(keyTokenMark('key__' + slug).range(node.from, node.to));
  }
}

function build(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  const revealed: Set<number> = revealedLines(state);
  const push = (deco: Range<Decoration>): void => { decorations.push(deco); };

  const tree: Tree = ensureSyntaxTree(state, state.doc.length, PARSE_BUDGET_MS)
                  ?? syntaxTree(state);
  tree.iterate({
    enter: (node: SyntaxNodeRef): void => {
      // conceal + alignment (live, per-line), then DESCEND: wikiref values are
      // WikiLink children a sibling live extension (codemirror-wikirefs)
      // conceals; CamlKey children get their class marks next.
      camlAttributeConceal(state, revealed, node, push);
      camlDecorations(state, node, push);
    },
  });

  return Decoration.set(decorations, true);
}

// field + theme

/** the decoration field; tests assert on it directly, without an EditorView */
export const camlLiveField: StateField<DecorationSet> = StateField.define<DecorationSet>({
  create: (state: EditorState): DecorationSet => build(state),
  update: (deco: DecorationSet, tr): DecorationSet =>
    tr.docChanged || !tr.newSelection.eq(tr.startState.selection)
      ? build(tr.state)
      : deco,
  provide: (field: StateField<DecorationSet>): Extension => EditorView.decorations.from(field),
});

const baseTheme: Extension = EditorView.baseTheme({
  '.cm-live-caml-key': { display: 'inline-block' },
});

// public API

/**
 * the live-preview extension: conceal + key alignment + semantic classes.
 * Pair with the grammar:
 *
 *   markdown({ extensions: [caml()] }), camlLive()
 */
export function camlLive(): Extension {
  return [camlLiveField, baseTheme];
}
