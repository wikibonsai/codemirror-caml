# lezer-caml

[![A WikiBonsai Project](https://img.shields.io/badge/%F0%9F%8E%8B-A%20WikiBonsai%20Project-brightgreen)](https://github.com/wikibonsai/wikibonsai)
[![underhood: no magic](https://underhood-badge.netlify.app/badges/code-only.svg)](https://underhood-badge.netlify.app)
[![NPM package](https://img.shields.io/npm/v/@wikibonsai/lezer-caml)](https://npmjs.org/package/@wikibonsai/lezer-caml)

A [CodeMirror 6](https://codemirror.net/) markdown extension to process [:colon::attributes (CAML)](https://github.com/wikibonsai/caml).

Note that this plugin only parses the input -- it is up to you to assign appropriate attribute handling and/or index relationships (between files).

🕸️ Weave a semantic web in your [WikiBonsai](https://github.com/wikibonsai/wikibonsai) digital garden.

## Install

Install with [npm](https://docs.npmjs.com/cli/v9/commands/npm-install):

```
$ npm install @wikibonsai/lezer-caml
```

## Use

```js
import { markdown } from '@codemirror/lang-markdown';
import { caml } from '@wikibonsai/lezer-caml';

const opts = {
  addAttr: (key, value) => {
    // index CAML attribute
    console.log(`: ${key} :: ${value}`);
  },
};

// Add to CodeMirror's markdown extensions
const md = markdown({
  extensions: [caml(opts)],
});
```

Raw HTML is text to this extension. It removes `@lezer/markdown`'s `HTMLBlock` and `HTMLTag` parsers, so a tag alone on a line does not hide the attribute lines below it, and a tag inside a value is plain text. Angle-bracket autolinks (`<https://example.com>`) go with the `HTMLTag` parser; GFM's `Autolink` extension covers bare URLs.

Wiki-type values (`[[wikirefs]]`) inside CAML lines are left as inline text so [`lezer-wikirefs`](https://github.com/wikibonsai/lezer-wikirefs) can handle them if loaded alongside this extension.

## Syntax

For syntax specifications, see the [caml spec](https://github.com/wikibonsai/caml).

Supports:

- **Prefixed:** `: key :: value`
- **Unprefixed:** `key :: value`
- **Multi-value:** continuation lines with indentation or markdown list items

## System

`caml()` hands the markdown parser one block parser plus the node names and highlight tags it emits. The block parser owns the attribute line: it marks the prefix, key and separator, splits comma and list values, and reports each value through `addAttr`. A value holding a `[[wikiref]]` is passed to the parser's installed inline extensions instead. Key characters and block-scalar markers come from [caml](https://github.com/wikibonsai/caml).

```mermaid
%% wb:diagram system
%% wb:unbound consumers
%% wb:unbound inline
%% wb:role blue = stateless compute
flowchart TB
    inline["<b>inline parsers</b><br/>the parser's installed inline extensions"]

    camlattr["<b>camlattr</b><br/>block parser for attribute lines, list values and block scalars<br/>owns: nothing<hr/><i>src/lib/caml.ts, src/util/const.ts</i>"]

    camlext["<b>caml()</b><br/>builds the MarkdownConfig the options enable<br/>owns: the node names (NODE)<hr/><i>src/index.ts, src/util/types.ts</i>"]

    consumers["<b>consumers</b><br/>own the markdown parser and the editor"]

    inline -.->|"wikiref values in, inline elements out"| camlattr
    camlattr -.->|"options in, block parser out"| camlext
    camlext -.->|"options in, MarkdownConfig out"| consumers
    camlattr -->|"markdown in, CamlAttribute elements and addAttr calls out"| consumers

    style camlattr stroke:#5a8fd6,stroke-width:2px,fill:none
    style consumers stroke-dasharray:6 4,fill:none
    style inline stroke-dasharray:6 4,fill:none
```

## API

### `caml()`

```ts
caml(opts?: CamlOpts): MarkdownConfig
```

Builds the markdown extension for CAML attribute lines: its node names, their highlight tags, and the attribute block parser. With `attrs.enable: false` it returns a config that defines nothing.

- `opts`: the `addAttr` hook and the toggle (see [Options](#options)).
- returns: a `MarkdownConfig` to pass in `markdown({ extensions })`.

### `NODE`

```ts
NODE: { readonly [K in CamlNodeName]: K }
```

Each node name the extension defines (`CamlAttribute`, `CamlMark`, `CamlKey`, `CamlValue`, `CamlComma`), keyed by itself. Match syntax tree nodes by these constants instead of string literals.

## Options

### `addAttr: (key: string, value: string) => void`

Called once per value as attrs are parsed; use for metadata or indexing.

- Values fire one at a time, in document order. A list value fires once per item.
- An empty value (`: key ::` with no list items following) fires once with `''`, which caml resolves to `null`.
- A repeated key fires again for each new value. For caml's merged data, use `load(content).data` from [caml](https://github.com/wikibonsai/caml).

### `attrs.enable`

A boolean that toggles CAML parsing on/off. Default: `true`.
