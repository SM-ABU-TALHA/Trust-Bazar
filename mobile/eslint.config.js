const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/**', '.expo/**', '.expo-export/**'],
    rules: {
      // Screens load their data from the API on mount; this rule targets
      // render-time state sync, not async fetch results.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]);
