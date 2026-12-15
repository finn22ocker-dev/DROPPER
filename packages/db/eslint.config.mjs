import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(js.configs.recommended, ...tseslint.configs.recommended, {
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    // Zeilen aus `pg` sind untypisiert; die Abbildung auf geteilte Typen passiert in toCard/toRelease/toSummary.
    '@typescript-eslint/no-explicit-any': 'off',
  },
});
