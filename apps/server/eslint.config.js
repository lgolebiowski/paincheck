import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Each workspace package has its own tsconfig; tell the parser which one, or editors that lint the whole repo
  // in one ESLint process (e.g. the VS Code extension) can't choose between them.
  { languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } } },
);
