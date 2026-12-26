/**
 * spec conformance: run the caml-spec catalog's markdown through lezer-caml
 * MOUNTED IN A REAL CODEMIRROR EDITOR STATE and check the addAttr DATA
 * payload against each case's expected parse data.
 *
 * The parse is driven by @codemirror/lang-markdown + ensureSyntaxTree instead of
 * bare @lezer/markdown: the grammar must work inside actual CodeMirror. Payload
 * semantics are the same as lezer-caml's spec-conformance suite
 */
import assert from 'node:assert/strict';
import type { Tree } from '@lezer/common';

import {
  camlCases,
  camlNoValCases,
  camlInvalidCases,
  camlWikiParseCases,
} from '@wikibonsai/caml-spec';
import type { CamlTestCase } from '@wikibonsai/caml-spec';
import type { WikiRefTestCase } from '@wikibonsai/wikirefs-spec';
import { wikiMixedCases } from '@wikibonsai/wikirefs-spec';
import * as camlParser from '@wikibonsai/lezer-caml';
import * as lezerWikirefs from '@wikibonsai/lezer-wikirefs';

import { parseInEditor } from './util';

interface ParseEntry {
  type: string;
  string: string;
  value: any;
}

/**
 * expected (key, value) pairs from the spec data, in document order per key —
 * same normalization as the lezer suite (raw source strings; wiki entries
 * report the ref TARGET; blob fallback to parse.string)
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

/**
 * `dual` = also load the sibling lezer-wikirefs grammar, so wiki-valued attrs
 * (`: key :: [[ref]]`) get their refs upgraded to WikiLinks (the caml+wikirefs
 * combined sweep); `false` runs caml standalone (refs left unrendered)
 */
function runGroup(groupName: string, cases: CamlTestCase[], dual: boolean): void {
  describe(groupName, () => {

    for (const testcase of cases) {
      it(testcase.descr, () => {
        const attrs: [string, string][] = [];
        const opts: camlParser.CamlOpts = { addAttr: (k: string, v: string) => attrs.push([k, v]) };
        if (dual) {
          parseInEditor(testcase.mkdn, [
            camlParser.caml(opts),
            lezerWikirefs.wikirefs({ attrs: { enable: false } }),
          ]);
        } else {
          parseInEditor(testcase.mkdn, [camlParser.caml(opts)]);
        }
        // trailing-newline fidelity is caml-mkdn scanner trivia — compare
        // content, not trailing newlines (see lezer-caml's suite)
        const clip = (pairs: [string, string][]): [string, string][] =>
          pairs.map(([k, v]: [string, string]) => [k, v.replace(/\n+$/, '')]);
        assert.deepStrictEqual(clip(groupByKey(attrs)), clip(expectedPairs(testcase)));
      });
    }

  });
}

describe('caml-spec conformance in CodeMirror (addAttr data payload)', () => {

  // one runGroup row per spec group
  /* eslint-disable @stylistic/max-len */
  runGroup('primitives (camlCases)', camlCases, false);
  runGroup('no-value keys', camlNoValCases, false);
  runGroup('invalid values (type-resolution edges -> still attrs)', camlInvalidCases, false);
  runGroup('wiki values (standalone: caml owns the attr, refs unrendered)', camlWikiParseCases, false);
  /* eslint-enable @stylistic/max-len */

});

describe('caml-spec conformance in CodeMirror (dual: + lezer-wikirefs)', () => {

  runGroup('primitives (camlCases)', camlCases, true);
  runGroup('wiki values (refs upgraded to WikiLinks)', camlWikiParseCases, true);

});

// the shared SAME-LINE fall-through cases from wikirefs-spec (mixed.ts): an attr-shaped
// line that is actually a typed wikilink. caml must decline each (emit NO CamlAttribute)
// so wikirefs' inline parser owns the ref. Mirrors lezer-caml's w-wiki.spec.ts — same
// filter, same assertion, driven through a REAL CodeMirror editor state here. excluded:
// footnote rows (a gfm-render concern, covered in the wikirefs parsers), caml:false rows
// (caml legitimately eats them), and multi-line "link on a later line" rows (the empty
// `: key ::` is a separate key-only line, legitimately an in-progress attr).
describe('caml declines same-line wikiattr -> wikilink fall-throughs (no CamlAttribute)', () => {

  // mirrors lezer-caml's findNode(..., 'CamlAttribute'): walk the forced syntax tree and
  // report whether ANY node is named CamlAttribute.
  const hasCamlAttribute = (mkdn: string): boolean => {
    const tree: Tree = parseInEditor(mkdn, [camlParser.caml()]);
    let found: boolean = false;
    tree.iterate({ enter(n) { if (n.name === 'CamlAttribute') { found = true; } } });
    return found;
  };

  const declineCases: WikiRefTestCase[] = wikiMixedCases.filter(
    (tc: WikiRefTestCase): boolean => tc.descr.includes('fall-through; wikiattr -> wikilink')
                                   && !tc.descr.includes('footnote')
                                   && tc.caml !== false
                                   && !tc.mkdn.includes('\n\n'),
  );

  for (const tc of declineCases) {
    it(`declines (spec): ${tc.descr}`, () => {
      assert.strictEqual(hasCamlAttribute(tc.mkdn), false);
    });
  }

});
