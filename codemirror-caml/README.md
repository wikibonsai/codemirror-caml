# codemirror-caml

[![A WikiBonsai Project](https://img.shields.io/badge/%F0%9F%8E%8B-A%20WikiBonsai%20Project-brightgreen)](https://github.com/wikibonsai/wikibonsai)
[![underhood: no magic](https://underhood-badge.netlify.app/badges/code-only.svg)](https://underhood-badge.netlify.app)
[![NPM package](https://img.shields.io/npm/v/@wikibonsai/codemirror-caml)](https://npmjs.org/package/@wikibonsai/codemirror-caml)

A [CodeMirror 6](https://codemirror.net/) live-preview extension for [CAML](https://github.com/wikibonsai/caml) attributes: conceal the `: key :: value` plumbing and column-align keys, revealing raw markup when the selection touches an attribute line.

Builds on [lezer-caml](https://github.com/wikibonsai/lezer-caml) (the grammar layer) the way `@codemirror/lang-python` builds on `@lezer/python`. Install this package for live preview; install `lezer-caml` alone for parsing and highlighting only.

🕸️ Weave a semantic web in your [WikiBonsai](https://github.com/wikibonsai/wikibonsai) digital garden.

## Install

Install with [npm](https://docs.npmjs.com/cli/v9/commands/npm-install):

```
$ npm install @wikibonsai/codemirror-caml
```

## Use

```js
import { markdown } from '@codemirror/lang-markdown';
import { caml } from '@wikibonsai/lezer-caml';
import { camlLive } from '@wikibonsai/codemirror-caml';

// ...

const view = new EditorView({
  extensions: [
    markdown({ extensions: [caml()] }),
    camlLive(),
  ],
});
```

Plays well beside [atomic-editor](https://github.com/kenforthewin/atomic-editor)'s live-preview extensions: CodeMirror extensions compose, and each concealer minds its own syntax nodes.

## System

`camlLive()` is one StateField that walks the syntax tree and rebuilds its decoration set whenever the document or the selection changes. Each node it visits goes through two per-node primitives: the concealer hides the prefix and separator marks and column-aligns keys on lines the selection does not touch, and the decorator marks every key with its semantic class and a `key__<slug>` token. Node names come from [lezer-caml](https://github.com/wikibonsai/lezer-caml) and slugs from [twine-utils](https://github.com/wikibonsai/twine-utils).

```mermaid
%% wb:diagram system
%% wb:unbound consumers
%% wb:role purple = owns state
%% wb:role blue = stateless compute
flowchart TB
    subgraph primitives[" "]
        conceal["<b>camlAttributeConceal</b><br/>hides prefix and separator marks, column-aligns keys per CamlAttribute block<br/>owns: nothing<hr/><i>src/index.ts</i>"]
        decorate["<b>camlDecorations</b><br/>cm-caml-key class plus key__slug token per CamlKey<br/>owns: nothing<hr/><i>src/index.ts</i>"]
    end

    field["<b>camlLive</b><br/>StateField plus base theme<br/>owns: the DecorationSet, rebuilt on doc or selection change<hr/><i>src/index.ts</i>"]

    consumers["<b>consumers</b><br/>own the EditorView and its extensions"]

    primitives -.->|"syntax nodes and revealed lines in, decoration ranges out"| field
    field -.->|"doc, selection and syntax tree in, DecorationSet out"| consumers

    style field stroke:#9b7fc7,stroke-width:2px,fill:none
    style primitives stroke:#5a8fd6,stroke-width:2px,fill:none
    style consumers stroke-dasharray:6 4,fill:none
```

## API

### `camlLive()`

```ts
camlLive(): Extension
```

Builds the live-preview extension: `camlLiveField` and a base theme. Pair it with the grammar, `markdown({ extensions: [caml()] })`. Lines the selection touches show raw syntax; every other attribute line conceals its `: ` and ` :: ` marks and column-aligns its keys.

- returns: the CodeMirror `Extension`.

### `camlLiveField`

```ts
camlLiveField: StateField<DecorationSet>
```

The state field `camlLive()` installs. It rebuilds its decoration set when the document or the selection changes, so specs can assert decorations against the field without an `EditorView`.

### `camlAttributeConceal()`

```ts
camlAttributeConceal(state: EditorState, revealed: Set<number>, node: SyntaxNodeRef, push: (deco: Range<Decoration>) => void): void
```

Pushes the conceal and alignment decorations for one `CamlAttribute` node and does nothing for any other node. One `CamlAttribute` node spans a whole block of attribute lines, so each key gets a cell as wide as the block's longest key. Lines in `revealed` are skipped.

- `state`: the editor state the node belongs to.
- `revealed`: the 1-based line numbers that show raw syntax.
- `node`: the syntax node to conceal.
- `push`: receives each decoration range.

### `camlDecorations()`

```ts
camlDecorations(state: EditorState, node: SyntaxNodeRef, push: (deco: Range<Decoration>) => void): void
```

Pushes the marks for one `CamlKey` node: the `cm-caml-key` class and a `key__<slug>` class that consumer color rules tint. It never conceals, so a consumer runs it in every mode. Any other node gets nothing.

- `state`: the editor state the node belongs to.
- `node`: the syntax node to decorate.
- `push`: receives each decoration range.

### `CAML_NODE_CLASS`

```ts
CAML_NODE_CLASS: Record<string, string>
```

The DOM class each caml syntax node wears, keyed by node name (`CamlKey` wears `cm-caml-key`). Consumer click, hover and context menu handlers find keys with `.closest()` on these classes.
