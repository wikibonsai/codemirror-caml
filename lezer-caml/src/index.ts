/**
 * lezer-caml — CodeMirror 6 markdown extension for :colon::attributes (CAML).
 *
 * Provides block-level parsing for CAML attribute lines:
 *   - Prefixed:   `: key :: value`
 *   - Unprefixed: `key :: value`
 *
 * CAML owns the attr line; the VALUE is delegated to the installed inline parsers
 * (via cx.parser.parseInline), so cm-wikirefs renders [[wikiref]] values when loaded
 */

import { tags, styleTags } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';

import type { CamlOpts } from './util/types';
import { camlattr } from './lib/caml';

// re-export public API
export type { CamlOpts } from './util/types';

/** the Lezer node names this grammar defines */
export type CamlNodeName = 'CamlAttribute' | 'CamlMark' | 'CamlKey' | 'CamlValue' | 'CamlComma';

/**
 * each `CamlNodeName`, keyed by itself: consumers match spans by these constants instead of
 * hand-syncing string literals
 */
export const NODE: { readonly [K in CamlNodeName]: K } = {
  CamlAttribute: 'CamlAttribute',
  CamlMark: 'CamlMark',
  CamlKey: 'CamlKey',
  CamlValue: 'CamlValue',
  CamlComma: 'CamlComma',
};

/**
 * the markdown extension for CAML attribute lines: its nodes, highlight tags and block parser;
 * `attrs.enable: false` returns one that defines nothing
 */
export function caml(opts?: CamlOpts): MarkdownConfig {
  const enabled: boolean = opts?.attrs?.enable !== false;

  if (!enabled) {
    return { defineNodes: [], parseBlock: [] };
  }

  return {
    defineNodes: [
      { name: NODE.CamlAttribute, block: true },
      NODE.CamlMark,
      NODE.CamlKey,
      NODE.CamlValue,
      NODE.CamlComma,
    ],
    props: [
      styleTags({
        'CamlMark': tags.processingInstruction,
        'CamlKey': tags.propertyName,
        'CamlValue': tags.string,
        'CamlComma': tags.separator,
      }),
    ],
    parseBlock: [
      camlattr(opts),
    ],
    // raw HTML is text: a tag alone on a line does not open an HTML block that hides the attr
    // lines below it, and a tag inside a value is plain text
    remove: ['HTMLBlock', 'HTMLTag'],
  };
}
