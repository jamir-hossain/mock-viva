import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';

const eslintConfig = defineConfig([
   ...nextVitals,
   ...nextTs,
   {
      rules: {
         'padding-line-between-statements': [
            'warn',
            { blankLine: 'always', prev: '*', next: 'return' },
            { blankLine: 'always', prev: '*', next: 'throw' },
            { blankLine: 'always', prev: ['const', 'let', 'var'], next: 'if' },
         ],
      },
   },
   // Override default ignores of eslint-config-next.
   globalIgnores([
      // Default ignores of eslint-config-next:
      '.next/**',
      'out/**',
      'build/**',
      'next-env.d.ts',
      // Installed skills, reference projects and browser-test output are not our code.
      '.claude/**',
      '.agents/**',
      '.context/**',
      '.playwright-mcp/**',
      '.vscode/**',
   ]),
]);

export default eslintConfig;
