export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'src/**/*.ts'],
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    rules: {
      'no-unused-vars': 'error',
      'no-undef': 'error',
    },
  },
];

