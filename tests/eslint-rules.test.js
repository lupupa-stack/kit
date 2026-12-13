import { expect, it } from 'vitest';
import { Linter } from 'eslint';
import parser from '@typescript-eslint/parser';
import local from '../eslint-rules.js';

const linter = new Linter();
const config = [{ languageOptions: { parser }, plugins: { local }, rules: { 'local/types-last': 'error' } }];

it('moves exported types and interfaces after code, preserving documentation and order', () => {
  const input = [
    'import x from "x";',
    '/** state */',
    'export type State = string;',
    'const value: State = x;',
    'interface Options { value: State }',
    'export function read(): State { return value; }',
    '',
  ].join('\n');
  const result = linter.verifyAndFix(input, config);

  expect(result.messages).toEqual([]);
  expect(result.output.indexOf('export function')).toBeLessThan(result.output.indexOf('/** state */'));
  expect(result.output.indexOf('export type')).toBeLessThan(result.output.indexOf('interface Options'));
  expect(result.output.match(/\/\*\* state \*\//g)).toHaveLength(1);
  expect(linter.verifyAndFix(result.output, config).fixed).toBe(false);
});

it('leaves type-only files and already ordered declarations alone', () => {
  expect(linter.verifyAndFix('export type State = string;\ninterface Options {}', config).fixed).toBe(false);
  expect(linter.verifyAndFix('const value = 1;\ntype State = number;', config).fixed).toBe(false);
});
