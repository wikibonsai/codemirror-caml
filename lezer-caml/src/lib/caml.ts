/**
 * block parser for CAML attributes (: key :: value).
 *
 * CAML OWNS the attr line — key, markers, and value. The VALUE is delegated to
 * the installed inline parsers via `cx.parser.parseInline`, so when lezer-wikirefs
 * is loaded its inline `[[ref]]` parser renders wiki values (the caml<->wikirefs
 * handoff, matching markdown-it-caml). Standalone (no wikirefs) a wiki value just
 * stays plain text — but the key is always parsed. Consumers pairing the two
 * should disable lezer-wikirefs' block wikiattr parser: wikirefs({ attrs: { enable: false } })
 */

import type { BlockContext, BlockParser, Line, Element } from '@lezer/markdown';

import * as caml from '@wikibonsai/caml';

import type { CamlOpts } from '../util/types';
import { CAML_LINE_RE } from '../util/const';

// caml does not import wikirefs (each parser works standalone): these markers are a
// delegation heuristic + target extraction; wikirefs' inline parser parses the refs.
/** a value with at least one [[wikiref]] is delegated to the inline parsers */
const HAS_WIKIREF_RE: RegExp = /\[\[.+?\]\]/;
/** each [[ref]] within a value (for the addAttr callback) */
const WIKIREF_RE: RegExp = /\[\[(.+?)\]\]/g;

/** a line the list walk read: its doc position and text */
interface ReadLine {
  from: number;
  text: string;
}

/** a mkdn list attr as caml's walkList read it */
interface ListRead {
  /** the bullet marks, indicators and values of its items */
  children: Element[];
  /** the end of its last item's line, or null when no item follows the key */
  end: number | null;
  /** false when the walk reached the doc's end */
  more: boolean;
}

/** comma positions OUTSIDE quoted spans — CAML quotes ('…' / "…") escape commas */
function commaPositions(text: string): number[] {
  const positions: number[] = [];
  let quote: string | null = null;
  for (let k: number = 0; k < text.length; k++) {
    const ch: string = text[k];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '\'' || ch === '"') {
      quote = ch;
    } else if (ch === ',') {
      positions.push(k);
    }
  }
  return positions;
}

/**
 * an item that is EXACTLY a bare pure `[[ref]]` — no #header, no |label, nothing
 * around it: the only ref shape valid as a caml wiki-attr value
 */
const PURE_REF_ITEM_RE: RegExp = /^\[\[[^\]#|]+\]\]$/;
/**
 * a VALID closed ref anywhere in the item (opens and closes with interior text). A
 * malformed `[[…` / empty `[[]]` does NOT match — those stay plain string values
 */
const CLOSED_REF_RE: RegExp = /\[\[[^\]]+\]\]/;

/**
 * whether a caml VALUE demotes its line to a typed inline wikilink. A wiki value stays a
 * caml attr only when every comma item is a bare pure `[[ref]]` or a ref-free primitive;
 * a closed ref with a #header / |label or trailing content makes `:type::` a LINKTYPE,
 * so caml declines and the wikiref inline parser owns the line. A malformed `[[…` or
 * empty `[[]]` is a plain string value
 */
function valueDemotesToWikilink(value: string): boolean {
  const trimmed: string = value.trim();
  if (!trimmed.includes('[[')) return false;
  let i: number = 0;
  for (const k of [...commaPositions(trimmed), trimmed.length]) {
    const item: string = trimmed.slice(i, k).trim();
    if (CLOSED_REF_RE.test(item) && !PURE_REF_ITEM_RE.test(item)) return true;
    i = k + 1;
  }
  return false;
}

/**
 * the caml line match, or null when the line is NOT a caml attr: either it fails the
 * shape, or its value demotes it to a typed inline wikilink (the handoff above)
 */
function camlAttrMatch(text: string): RegExpMatchArray | null {
  const match: RegExpMatchArray | null = CAML_LINE_RE.exec(text);
  if (!match) return null;
  const value: string = text.slice(match[0].length);
  // at most ONE optional space after `::` (space BEFORE `::` is fine, for pretty-printing)
  if (value.trim().length > 0 && (value.length - value.trimStart().length) >= 2) return null;
  if (valueDemotesToWikilink(value)) return null;
  return match;
}

/**
 * a block-scalar indicator (`>` `|` `>-` `>+` `|-` `|+`) alone after `::`, from caml's
 * RGX.MARKER.MLINE_STR; the indicator is a MARKER and the indented lines are the value
 */
const MLINE_INDICATOR_RE: RegExp = new RegExp('^(?:' + caml.RGX.MARKER.MLINE_STR.source + ')$');

export function camlattr(opts: CamlOpts | undefined): BlockParser {
  return {
    name: 'CamlAttribute',

    // a caml attr line INTERRUPTS an open leaf (paragraph), so an attr right after a
    // list item or blockquote parses top-level instead of as a lazy continuation line.
    // Nested attrs (`> :k :: v`, `- :k :: v`) are still rejected by parse()'s guard.
    endLeaf(_cx: BlockContext, line: Line): boolean {
      return camlAttrMatch(line.text) !== null;
    },

    parse(cx: BlockContext, line: Line): boolean {
      // caml attrs are TOP-LEVEL only (spec: not allowed inside lists/blockquotes)
      if (cx.parentType().name !== 'Document') return false;
      const match: RegExpMatchArray | null = camlAttrMatch(line.text);
      if (!match) return false;

      const start: number = cx.lineStart;

      // multiline string (block scalar): the value is a lone block-scalar indicator.
      // caml owns the whole block — the indicator marker + the indented continuation
      // lines (interior blank lines do not terminate it).
      if (MLINE_INDICATOR_RE.test(line.text.slice(match[0].length).trim())) {
        return parseMultilineBlock(cx, line, match, opts);
      }

      const children: Element[] = [];
      // the block's extent tracks CONSUMED LINES: a standalone wiki item delegates to
      // inline parsers that may emit nothing, and the block must still span its line
      let consumedEnd: number;
      // consecutive caml lines share one block; cx sits on the caml line `attrMatch` read
      let attrMatch: RegExpMatchArray = match;
      for (;;) {
        children.push(...parseCamlLine(cx, line.text, attrMatch, opts));
        consumedEnd = cx.lineStart + line.text.length;
        // continuation values belong to the key that opened them, so addAttr never
        // reports an anonymous key
        const key: string = attrMatch[2];
        // an empty-value key that collects no values is an attr with value '' (null)
        let valueEmpty: boolean = camlValueIsEmpty(line.text, attrMatch);
        // an empty-value key (`: tags ::`) may open a mkdn list: caml's walkList owns its
        // extent and items. After an inline value a flush-left list is a markdown list
        const list: ListRead | null = valueEmpty ? readMkdnList(cx, line, key, opts) : null;
        let more: boolean;
        if (list === null) {
          more = cx.nextLine();
        } else {
          children.push(...list.children);
          valueEmpty = (list.end === null);
          consumedEnd = list.end ?? consumedEnd;
          more = list.more;
        }
        // indented lines continue the value, one CamlValue each
        while (more && !camlAttrMatch(line.text) && line.text.startsWith('  ')) {
          const trimmed: string = line.text.trimStart();
          consumedEnd = cx.lineStart + line.text.length;
          if (trimmed.length > 0) {
            valueEmpty = false;
            const contentStart: number = cx.lineStart + (line.text.length - trimmed.length);
            children.push(cx.elt('CamlValue', contentStart, consumedEnd));
            opts?.addAttr?.(key, trimmed);
          }
          more = cx.nextLine();
        }
        if (valueEmpty) {
          opts?.addAttr?.(key, '');
        }
        const nextMatch: RegExpMatchArray | null = more ? camlAttrMatch(line.text) : null;
        // a caml line whose value is a block-scalar indicator starts its OWN
        // multiline block (parseMultilineBlock): do not consume it here
        if (!nextMatch || MLINE_INDICATOR_RE.test(line.text.slice(nextMatch[0].length).trim())) {
          break;
        }
        attrMatch = nextMatch;
      }

      // children must be in document order for the tree builder (inline value
      // elements + commas can interleave)
      children.sort((a: Element, b: Element) => a.from - b.from);
      cx.addElement(cx.elt('CamlAttribute', start, consumedEnd, children));
      return true;
    },
  };
}

/**
 * read the mkdn list under an empty-value key with caml's walkList, which owns the list's
 * extent and items. The walk pulls one line at a time, so on return cx sits on the first
 * line past the list, or the doc has ended. null when caml does not read the key line as a
 * list key; cx has not moved then. `cx` sits on the key line when called
 */
function readMkdnList(
  cx: BlockContext,
  line: Line,
  key: string,
  opts?: CamlOpts,
): ListRead | null {
  const start: number = cx.lineStart;
  const read: ReadLine[] = [];
  let more: boolean = true;
  function* docLines(): Generator<string> {
    read.push({ from: cx.lineStart, text: line.text });
    yield line.text;
    while (cx.nextLine()) {
      read.push({ from: cx.lineStart, text: line.text });
      yield line.text;
    }
    more = false;
  }
  const walk: caml.CamlListWalk | null = caml.walkList(docLines());
  if (walk === null) {
    return null;
  }

  const children: Element[] = [];
  // the line holding the item being read (items and read lines both run in doc order)
  let i: number = 0;
  for (const item of walk.items) {
    // walk offsets count from the key line's start, and top-level lines are contiguous
    const from: number = start + item.start;
    const to: number = start + item.end;
    for (; (i + 1 < read.length) && (read[i + 1].from <= from); i++);
    const itemLine: ReadLine = read[i];
    const lineEnd: number = itemLine.from + itemLine.text.length;
    // the bullet is a structural MARKER (grey, like `:` / `::` and wikiref brackets)
    const bulletFrom: number = lineEnd - itemLine.text.trimStart().length;
    children.push(cx.elt('CamlMark', bulletFrom, bulletFrom + 1));
    // the rest of the bullet line: a block item's indicator, or an inline item's value
    const text: string = itemLine.text.slice(from - itemLine.from);
    if (MLINE_INDICATOR_RE.test(text.trim())) {
      // a block item: the indicator is a MARKER, each body line with text is a value,
      // and addAttr gets the indicator and body lines once
      children.push(cx.elt('CamlMark', from, from + text.trim().length));
      for (; (i + 1 < read.length) && (read[i + 1].from < to); i++) {
        const body: ReadLine = read[i + 1];
        const bodyText: string = body.text.trimStart();
        if (bodyText.length > 0) {
          const bodyEnd: number = body.from + body.text.length;
          children.push(cx.elt('CamlValue', bodyEnd - bodyText.length, bodyEnd));
        }
      }
      opts?.addAttr?.(key, item.string);
    } else if (HAS_WIKIREF_RE.test(text)) {
      // a wiki item delegates to the installed inline parsers, same as inline wiki
      // values (WikiLink renders INSIDE the caml block)
      children.push(...cx.parser.parseInline(text, from));
      WIKIREF_RE.lastIndex = 0;
      let rm: RegExpExecArray | null;
      while ((rm = WIKIREF_RE.exec(text)) !== null) {
        opts?.addAttr?.(key, rm[1].split(/[#|]/)[0]);
      }
    } else {
      // an empty item has its bullet and no value
      if (text.length > 0) {
        children.push(cx.elt('CamlValue', from, lineEnd));
      }
      opts?.addAttr?.(key, text);
    }
  }
  const last: ReadLine = read[i];
  return {
    children,
    end: (walk.items.length > 0) ? (last.from + last.text.length) : null,
    more,
  };
}

/**
 * parse a multiline (block-scalar) CAML value: `: key :: >` + indented continuation
 * lines. The indicator (`> | >- >+ |- |+`) is a MARKER; each indented line is a
 * CamlValue. Interior blank lines are consumed but do not terminate the block. Fires
 * addAttr once with (key, joined content). `cx` sits on the attr line when called
 */
function parseMultilineBlock(
  cx: BlockContext,
  line: Line,
  match: RegExpMatchArray,
  opts?: CamlOpts,
): boolean {
  const start: number = cx.lineStart;
  const { children, afterSep }: { children: Element[]; afterSep: number } =
    parseCamlHeader(cx, start, line.text, match);

  // block-scalar indicator → marker
  const valueText: string = line.text.slice(match[0].length);
  const indTrimmed: string = valueText.trimStart();
  const indStart: number = afterSep + (valueText.length - indTrimmed.length);
  const indicator: string = indTrimmed.trimEnd();
  children.push(cx.elt('CamlMark', indStart, indStart + indicator.length));
  let end: number = indStart + indicator.length;

  // indented lines are the value; interior blank lines join it only when content follows.
  // the payload is the RAW source after `::` (indicator + lines verbatim, trailing blanks
  // excluded), matching caml-spec's data.string; fold/chomp is a caml load concern
  const rawParts: string[] = [line.text.slice(match[0].length)];
  let pendingBlanks: number = 0;
  while (cx.nextLine()) {
    const t: string = line.text;
    if (t.trim() === '') {
      pendingBlanks++; // blank — consumed; joins the value only if content follows
      continue;
    } else if (t.startsWith('  ')) {
      for (; pendingBlanks > 0; pendingBlanks--) rawParts.push('');
      const lineStart: number = cx.lineStart;
      const trimmed: string = t.trimStart();
      const valueFrom: number = lineStart + (t.length - trimmed.length);
      children.push(cx.elt('CamlValue', valueFrom, lineStart + t.length));
      rawParts.push(t);
      end = lineStart + t.length;
    } else {
      break;
    }
  }

  children.sort((a: Element, b: Element) => a.from - b.from);
  cx.addElement(cx.elt('CamlAttribute', start, end, children));
  // metadata: fire once with the raw source value (indicator + lines verbatim)
  opts?.addAttr?.(match[2], rawParts.join('\n'));
  return true;
}

/**
 * whether a caml line's inline value (after `::`) is empty — i.e. a list-valued key
 * (`: tags ::`) whose values may follow as a mkdn-separated list
 */
function camlValueIsEmpty(text: string, match: RegExpMatchArray): boolean {
  return text.slice(match[0].length).trim().length === 0;
}

/**
 * emit the CAML line HEADER — prefix `:` marker (if any), key, `::` marker — and
 * return the position just after `::` (where the value begins)
 */
function parseCamlHeader(
  cx: BlockContext,
  lineStart: number,
  text: string,
  match: RegExpMatchArray,
): { children: Element[]; afterSep: number } {
  const children: Element[] = [];
  const prefix: string = match[1];
  const key: string = match[2];
  const sep: string = match[3];

  // prefix colon marker
  if (prefix.trimStart().startsWith(':')) {
    const colonPos: number = lineStart + prefix.indexOf(':');
    children.push(cx.elt('CamlMark', colonPos, colonPos + 1));
  }

  // key
  const keyStart: number = lineStart + prefix.length;
  const keyEnd: number = keyStart + key.length;
  children.push(cx.elt('CamlKey', keyStart, keyEnd));

  // :: separator
  const sepStart: number = keyEnd + sep.indexOf('::');
  children.push(cx.elt('CamlMark', sepStart, sepStart + 2));

  return { children, afterSep: lineStart + match[0].length };
}

/**
 * parse a single CAML line into child elements (key + markers + value).
 * `cx` sits on that line when called
 */
function parseCamlLine(
  cx: BlockContext,
  text: string,
  match: RegExpMatchArray,
  opts?: CamlOpts,
): Element[] {
  const lineStart: number = cx.lineStart;
  const { children, afterSep }: { children: Element[]; afterSep: number } =
    parseCamlHeader(cx, lineStart, text, match);
  const key: string = match[2];

  // value
  const valueText: string = text.slice(match[0].length);
  const valueTrimmed: string = valueText.trimStart();
  if (valueTrimmed.length > 0) {
    const valueStart: number = afterSep + (valueText.length - valueTrimmed.length);

    // comma positions are QUOTE-AWARE everywhere: `"a, b"` is ONE value (caml-mkdn's
    // quoted-comma escape), so a quoted comma neither splits nor gets a CamlComma mark
    const commas: number[] = commaPositions(valueTrimmed);

    if (HAS_WIKIREF_RE.test(valueTrimmed)) {
      // DELEGATE the value to the installed inline parsers (cm-wikirefs renders the refs).
      children.push(...cx.parser.parseInline(valueTrimmed, valueStart));
      // per comma item: refs report their targets, primitives their raw text and keep
      // their CamlValue highlight (MIXED lists `[[a]], 2` fire addAttr for both)
      let i: number = 0;
      for (const k of [...commas, valueTrimmed.length]) {
        const raw: string = valueTrimmed.slice(i, k);
        const lead: number = raw.length - raw.trimStart().length;
        const item: string = raw.trim();
        if (item.length > 0) {
          if (HAS_WIKIREF_RE.test(item)) {
            WIKIREF_RE.lastIndex = 0;
            let rm: RegExpExecArray | null;
            while ((rm = WIKIREF_RE.exec(item)) !== null) {
              opts?.addAttr?.(key, rm[1].split(/[#|]/)[0]);
            }
          } else {
            const from: number = valueStart + i + lead;
            children.push(cx.elt('CamlValue', from, from + item.length));
            opts?.addAttr?.(key, item);
          }
        }
        if (k < valueTrimmed.length) {
          children.push(cx.elt('CamlComma', valueStart + k, valueStart + k + 1));
        }
        i = k + 1;
      }
    } else if (commas.length > 0) {
      // comma-separated primitives: a CamlValue per item + a CamlComma per separator;
      // addAttr fires once per item
      let i: number = 0;
      for (const k of [...commas, valueTrimmed.length]) {
        const raw: string = valueTrimmed.slice(i, k);
        const lead: number = raw.length - raw.trimStart().length;
        const item: string = raw.trim();
        if (item.length > 0) {
          const from: number = valueStart + i + lead;
          children.push(cx.elt('CamlValue', from, from + item.length));
          opts?.addAttr?.(key, item);
        }
        if (k < valueTrimmed.length) {
          children.push(cx.elt('CamlComma', valueStart + k, valueStart + k + 1));
        }
        i = k + 1;
      }
    } else {
      const valueEnd: number = lineStart + text.length;
      children.push(cx.elt('CamlValue', valueStart, valueEnd));
      opts?.addAttr?.(key, valueTrimmed);
    }
  }

  return children;
}
