import assert from 'node:assert/strict';

import type { MarkdownConfig, NodeSpec } from '@lezer/markdown';

import { caml, NODE } from '../../src/index';
import type { CamlOpts } from '../../src/index';


interface ConfigCase {
  opts?: CamlOpts;
  /** the node names caml() defines, in order */
  nodes: string[];
  /** the block parser names, in order */
  blockParsers: string[];
}

function nodeName(node: string | NodeSpec): string {
  return (typeof node === 'string') ? node : node.name;
}

function testConfig(params: ConfigCase): () => void {
  return (): void => {
    const config: MarkdownConfig = caml(params.opts);
    const names: string[] = (config.defineNodes ?? []).map(nodeName);
    const parsers: string[] = (config.parseBlock ?? []).map((p: { name: string }) => p.name);
    assert.deepStrictEqual(names, params.nodes);
    assert.deepStrictEqual(parsers, params.blockParsers);
  };
}

describe('caml', () => {

  describe('NODE', () => {

    it('maps every node name to itself', () => {
      assert.deepStrictEqual(NODE, {
        CamlAttribute: 'CamlAttribute',
        CamlMark: 'CamlMark',
        CamlKey: 'CamlKey',
        CamlValue: 'CamlValue',
        CamlComma: 'CamlComma',
      });
    });

  });

  describe('markdown config', () => {

    it('defines the caml nodes and one block parser with no options', testConfig({
      nodes: ['CamlAttribute', 'CamlMark', 'CamlKey', 'CamlValue', 'CamlComma'],
      blockParsers: ['CamlAttribute'],
    }));

    it('defines the caml nodes and one block parser when attrs are enabled', testConfig({
      opts: { attrs: { enable: true } },
      nodes: ['CamlAttribute', 'CamlMark', 'CamlKey', 'CamlValue', 'CamlComma'],
      blockParsers: ['CamlAttribute'],
    }));

    it('defines nothing when attrs are disabled', testConfig({
      opts: { attrs: { enable: false } },
      nodes: [],
      blockParsers: [],
    }));

    it('marks CamlAttribute as a block node', () => {
      const attrNode: string | NodeSpec | undefined = caml().defineNodes?.[0];
      assert.deepStrictEqual(attrNode, { name: 'CamlAttribute', block: true });
    });

  });

});
