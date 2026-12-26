/**
 * spec conformance: run the caml-spec catalog's markdown through the lezer block
 * parser and check the addAttr DATA payload against each case's expected parse data.
 *
 * lezer-caml is a HIGHLIGHTER, not a renderer: html expectations don't apply, but
 * the (key, value) pairs reported to addAttr must agree with the spec's `data.parse`:
 *   - wiki-typed entries  → the ref TARGET (brackets/alias stripped), matching the
 *     wikiattr callback semantics
 *   - everything else     → the raw value string
 * This is the net that catches mixed wiki + caml shape bugs the hand-written suites miss
 */
import assert from 'node:assert/strict';
import { parser as mdParser } from '@lezer/markdown';

import {
  camlCases,
  camlNoValCases,
  camlInvalidCases,
  camlWikiParseCases,
} from '@wikibonsai/caml-spec';
import type { CamlTestCase } from '@wikibonsai/caml-spec';
import * as lezerWikirefs from '@wikibonsai/lezer-wikirefs';

import { parseNodes } from './util';
import { caml } from '../../src/index';
import type { CamlOpts } from '../../src/index';

interface ParseEntry {
  type: string;
  string: string;
  value: any;
}

function collectDual(text: string, opts: CamlOpts): void {
  const p = mdParser.configure([caml(opts), lezerWikirefs.wikirefs({ attrs: { enable: false } })]);
  p.parse(text);
}

/**
 * expected (key, value) pairs from the spec data, in document order per key.
 * the highlighter reports RAW SOURCE strings, so the comparand is data.string
 * (raw, e.g. 'Null' not the normalized parse.string 'null') aligned per entry;
 * wiki entries report the ref TARGET (parse.value); when data.string is an
 * unaligned blob (mkdn lists holding block scalars) fall back to parse.string,
 * which is per-item raw there
 */
function expectedPairs(testcase: CamlTestCase): [string, string][] {
  const pairs: [string, string][] = [];
  const parse: Record<string, ParseEntry | ParseEntry[]> = testcase.data?.parse ?? {};
  const strings: Record<string, string | string[]> = testcase.data?.string ?? {};
  for (const [key, entryOrList] of Object.entries(parse)) {
    const entries: ParseEntry[] = Array.isArray(entryOrList) ? entryOrList : [entryOrList];
    const rawOrList: string | string[] | undefined = strings[key];
    const raws: string[] | null = Array.isArray(rawOrList)
                                ? rawOrList
                                : (entries.length === 1 && rawOrList !== undefined
                                  ? [rawOrList]
                                  : null);
    entries.forEach((entry: ParseEntry, i: number) => {
      if (entry.type === 'wiki') {
        pairs.push([key, String(entry.value)]);
      } else {
        pairs.push([key, raws && raws[i] !== undefined ? String(raws[i]) : entry.string]);
      }
    });
  }
  return pairs;
}

/**
 * addAttr streams in document order; the spec data merges repeated keys into one
 * list per key (key order = first appearance), so group the stream the same way
 */
function groupByKey(pairs: [string, string][]): [string, string][] {
  const byKey: Map<string, [string, string][]> = new Map();
  for (const pair of pairs) {
    const group: [string, string][] = byKey.get(pair[0]) ?? [];
    group.push(pair);
    byKey.set(pair[0], group);
  }
  return [...byKey.values()].flat();
}

function runGroup(groupName: string, cases: CamlTestCase[], dual: boolean): void {
  describe(groupName, () => {

    for (const testcase of cases) {
      it(testcase.descr, () => {
        const attrs: [string, string][] = [];
        const opts: CamlOpts = { addAttr: (k: string, v: string) => attrs.push([k, v]) };
        if (dual) {
          collectDual(testcase.mkdn, opts);
        } else {
          parseNodes(testcase.mkdn, opts);
        }
        // compare content without trailing newlines: data.string carries the final
        // line terminator inconsistently (chomp/keep is a caml load concern)
        const clip = (pairs: [string, string][]): [string, string][] =>
          pairs.map(([k, v]: [string, string]) => [k, v.replace(/\n+$/, '')]);
        assert.deepStrictEqual(clip(groupByKey(attrs)), clip(expectedPairs(testcase)));
      });
    }

  });
}

describe('caml-spec conformance (addAttr data payload)', () => {

  // one runGroup row per spec group
  /* eslint-disable @stylistic/max-len */
  runGroup('primitives (camlCases)', camlCases, false);
  runGroup('no-value keys', camlNoValCases, false);
  runGroup('invalid values (type-resolution edges -> still attrs)', camlInvalidCases, false);
  runGroup('wiki values (standalone: caml owns the attr, refs unrendered)', camlWikiParseCases, false);
  /* eslint-enable @stylistic/max-len */

});

// no wiki-no-parse group: the lezer parser always delegates wiki values to the
// installed inline parsers.

describe('caml-spec conformance (dual: + lezer-wikirefs)', () => {

  runGroup('primitives (camlCases)', camlCases, true);
  runGroup('wiki values (refs upgraded to WikiLinks)', camlWikiParseCases, true);

});
