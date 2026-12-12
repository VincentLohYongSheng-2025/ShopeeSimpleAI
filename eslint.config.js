import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', '.shop-data/'] },
  ...tseslint.configs.recommended,
);
