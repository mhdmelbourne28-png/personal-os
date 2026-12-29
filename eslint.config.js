import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'personal-os-plugin/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
