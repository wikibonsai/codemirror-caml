/** test utilities — parse markdown and inspect the Lezer tree */

import assert from 'node:assert/strict';

import { parser as mdParser } from '@lezer/markdown';
import { caml } from '../../src/index';
import type { CamlOpts } from '../../src/index';

export interface TreeNode {
  name: string;
  from: number;
  to: number;
  text: string;
}

/** parse markdown and return flat list of all tree nodes */
export function parseNodes(text: string, opts?: CamlOpts): TreeNode[] {
  const ext = caml(opts);
  const p = mdParser.configure([ext]);
  const tree = p.parse(text);
  const nodes: TreeNode[] = [];
  tree.iterate({
    enter(node) {
      nodes.push({
        name: node.name,
        from: node.from,
        to: node.to,
        text: text.slice(node.from, node.to),
      });
    },
  });
  return nodes;
}

/** parse and return just the node type names */
export function parseNames(text: string, opts?: CamlOpts): string[] {
  return parseNodes(text, opts).map(n => n.name);
}

/** find first node with the given type name */
export function findNode(nodes: TreeNode[], name: string): TreeNode | undefined {
  return nodes.find(n => n.name === name);
}

/** find all nodes with the given type name */
export function findAll(nodes: TreeNode[], name: string): TreeNode[] {
  return nodes.filter(n => n.name === name);
}

/** parse and return [nodeName, text] pairs — a flat parse "table" for data-format assertions */
export function parsePairs(text: string, opts?: CamlOpts): [string, string][] {
  return parseNodes(text, opts).map(n => [n.name, n.text]);
}

/** data-format test case: parse `mkdn` and deep-equal its [name, text] pairs against `tags` */
export function testPairs(
  params: { mkdn: string; tags: [string, string][]; opts?: CamlOpts },
): () => void {
  return (): void => {
    assert.deepStrictEqual(parsePairs(params.mkdn, params.opts), params.tags);
  };
}

/** absence test case: parse `mkdn` and assert no node named `name` is produced */
export function testNoNode(params: { mkdn: string; name: string; opts?: CamlOpts }): () => void {
  return (): void => {
    assert.strictEqual(findNode(parseNodes(params.mkdn, params.opts), params.name), undefined);
  };
}
