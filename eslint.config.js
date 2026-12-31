import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
export default ts.config(
  { ignores: ['dist', 'node_modules', 'test-results', 'playwright-report', 'tools'] },
  ...ts.configs.recommended,
  { plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' } },
  {
    // Der Simulationskern bleibt frei von Oberfläche und echter Uhr (CLAUDE.md)
    files: ['src/sim/**', 'src/rules/**', 'src/scoring/**', 'src/tafel/**'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'localStorage'],
      'no-restricted-properties': ['error', { object: 'Date', property: 'now' }, { object: 'Math', property: 'random' }],
      'no-restricted-imports': ['error', { patterns: ['react', 'react-dom', '**/ui/*', '**/app/*'] }],
    },
  },
)
