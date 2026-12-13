import ts from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';
import local from './eslint-rules.js';

export default ts.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  ...ts.configs.recommended,
  stylistic.configs.customize({ indent: 2, quotes: 'single', semi: true, jsx: false }),
  { plugins: { local }, rules: {
    'local/types-last': 'error',
    'no-nested-ternary': 'error',
    '@stylistic/max-len': ['error', { code: 120, ignoreTemplateLiterals: true, ignoreRegExpLiterals: true }],
    '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: false }],
    '@stylistic/padding-line-between-statements': [
      'error',
      { blankLine: 'always', prev: ['type', 'interface', 'export'], next: '*' },
      { blankLine: 'always', prev: '*', next: 'return' },
      { blankLine: 'always', prev: ['const', 'let'], next: '*' },
      { blankLine: 'any', prev: ['const', 'let'], next: ['const', 'let'] },
      { blankLine: 'always', prev: 'block-like', next: '*' },
      { blankLine: 'always', prev: '*', next: 'block-like' },
      { blankLine: 'always', prev: 'import', next: '*' },
      { blankLine: 'any', prev: 'import', next: 'import' },
    ],
    'no-restricted-imports': ['error', {
      patterns: [{ group: ['./*', '../*'], message: 'Use the @/ alias for imports from src.' }],
    }],
  } },
  { files: ['eslint.config.js', 'tests/eslint-rules.test.js'], rules: { 'no-restricted-imports': 'off' } },
);
