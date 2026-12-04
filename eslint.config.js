import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// 変数に型注釈を付けたアロー (`const f: Handler = ...`) は対象外。function 宣言には関数型を丸ごと当てる構文がない
const FUNCTION_STYLE_RESTRICTED_SYNTAX = [
  {
    selector: 'Program > VariableDeclaration > VariableDeclarator:not([id.typeAnnotation]) > ArrowFunctionExpression',
    message: 'トップレベルの関数は function 宣言で書く',
  },
  {
    selector:
      'Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator:not([id.typeAnnotation]) > ArrowFunctionExpression',
    message: 'トップレベルの関数は function 宣言で書く',
  },
  {
    selector: ':function FunctionDeclaration',
    message: '関数の中のローカル関数はアロー関数で書く',
  },
];

const EXPORT_RESTRICTED_SYNTAX = [
  { selector: 'ExportDefaultDeclaration', message: '名前つき export だけを使う' },
  { selector: 'ExportAllDeclaration', message: 'export * を使わない。公開するものを名前で並べる' },
];

const TYPE_ASSERTION_RESTRICTED_SYNTAX = [
  {
    selector: 'TSAsExpression:not([typeAnnotation.typeName.name="const"])',
    message: 'as で型を曲げない。型か設計を直す (as const は可)',
  },
  { selector: 'TSTypeAssertion', message: '型アサーションで型を曲げない。型か設計を直す' },
];

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'src-tauri/target/**', 'src-tauri/gen/**'],
  },

  eslint.configs.recommended,

  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.recommendedTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2023,
      },
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports', disallowTypeAnnotations: true },
      ],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowAny: false, allowBoolean: false, allowNullish: false, allowNumber: true, allowRegExp: false },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        {
          allowDefaultCaseForExhaustiveSwitch: true,
          requireDefaultForNonUnion: true,
          considerDefaultExhaustiveForUnions: false,
        },
      ],
    },
  },

  {
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      'no-restricted-syntax': [
        'error',
        ...FUNCTION_STYLE_RESTRICTED_SYNTAX,
        ...EXPORT_RESTRICTED_SYNTAX,
        ...TYPE_ASSERTION_RESTRICTED_SYNTAX,
      ],

      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',

      'no-console': ['warn', { allow: ['info', 'warn', 'error'] }],
      'no-param-reassign': 'error',
      'max-depth': ['error', 3],
      // 1ファイル1つの主題 (project-structure)。目安は400行で、ここは機械の上限。
      // 空行とコメントは数えない (「なぜ」のコメントを書くほど分割を迫られるのは本意でない)
      'max-lines': ['error', { max: 450, skipBlankLines: true, skipComments: true }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },

  // 単語のリストはデータの表で、責務の境界で分けるものではない
  {
    files: ['src/words.ts'],
    rules: {
      'max-lines': 'off',
    },
  },

  // 設定ファイルは、道具が default export を求める
  {
    files: ['*.config.{js,ts}'],
    rules: {
      'no-restricted-syntax': ['error', ...FUNCTION_STYLE_RESTRICTED_SYNTAX, ...TYPE_ASSERTION_RESTRICTED_SYNTAX],
    },
  },

  eslintConfigPrettier,
);
