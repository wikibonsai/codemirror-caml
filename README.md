# codemirror-caml

[![A WikiBonsai Project](https://img.shields.io/badge/%F0%9F%8E%8B-A%20WikiBonsai%20Project-brightgreen)](https://github.com/wikibonsai/wikibonsai)
[![underhood: no magic](https://underhood-badge.netlify.app/badges/code-only.svg)](https://underhood-badge.netlify.app)

[CodeMirror 6](https://codemirror.net/) support for [CAML](https://github.com/wikibonsai/caml) attributes, layered the way [remark-caml](https://github.com/wikibonsai/remark-caml) layers remark support:

- [`lezer-caml`](./lezer-caml): the grammar, a Lezer markdown extension (parse + highlight tags). Install alone for parsing and highlighting.
- [`codemirror-caml`](./codemirror-caml): the live-preview extension (conceal, key-column alignment, reveal-on-selection, semantic classes). Builds on the grammar the way `@codemirror/lang-python` builds on `@lezer/python`.

🕸️ Weave a semantic web in your [WikiBonsai](https://github.com/wikibonsai/wikibonsai) digital garden.

## System

The grammar runs inside the markdown parser and turns attribute lines into CamlAttribute syntax nodes; the live-preview extension reads those nodes from the editor state and answers with decorations. The two packages share nothing but the node names the grammar exports. Key characters and block-scalar markers come from [caml](https://github.com/wikibonsai/caml), slugs from [twine-utils](https://github.com/wikibonsai/twine-utils).

```mermaid
%% wb:diagram system
%% wb:unbound consumers
%% wb:unbound inline
%% wb:role purple = owns state
%% wb:role blue = stateless compute
flowchart TB
    inline["<b>inline parsers</b><br/>the parser's installed inline extensions"]

    lezer["<b>lezer-caml</b><br/>the grammar: a Lezer markdown block parser plus node names and highlight tags<br/>owns: the node names (NODE)<hr/><i>lezer-caml/src/index.ts, lezer-caml/src/lib/caml.ts, lezer-caml/src/util/const.ts, lezer-caml/src/util/types.ts</i>"]

    cm["<b>codemirror-caml</b><br/>the live-preview extension: conceal, key alignment, semantic classes<br/>owns: the DecorationSet<hr/><i>codemirror-caml/src/index.ts</i>"]

    consumers["<b>consumers</b><br/>own the EditorView, its markdown parser and extensions"]

    inline -.->|"wikiref values in, inline elements out"| lezer
    lezer -.->|"NODE names"| cm
    lezer -.->|"options and markdown in, CamlAttribute syntax nodes and addAttr calls out"| consumers
    cm -.->|"doc, selection and syntax tree in, DecorationSet out"| consumers

    style lezer stroke:#5a8fd6,stroke-width:2px,fill:none
    style cm stroke:#9b7fc7,stroke-width:2px,fill:none
    style consumers stroke-dasharray:6 4,fill:none
    style inline stroke-dasharray:6 4,fill:none
```
