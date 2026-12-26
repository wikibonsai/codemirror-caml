import * as caml from '@wikibonsai/caml';

/**
 * match a CAML line: optional `:` prefix, key, `::` separator.
 *
 * The key char class is caml's canonical `RGX.VALID_CHARS.KEY`, so the parser
 * stays in sync with the spec (excludes `\n \r ! : ^ | [ ] \``; allows spaces
 * → multi-word keys). The surrounding capture groups give the block parser the
 * positions it needs: the trailing whitespace before `::` falls into group 3, so
 * the key text has no trailing space.
 *
 * Groups: 1 = prefix (leading ws + optional `:` + ws), 2 = key, 3 = `::` separator
 */
export const CAML_LINE_RE: RegExp = new RegExp(
  '^(\\s*:?\\s*)(' + caml.RGX.VALID_CHARS.KEY.source + '?)(\\s*::)',
);
