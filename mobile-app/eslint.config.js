const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/**', '.expo/**', '.npm-cache/**'],
    rules: {
      // These compiler-oriented rules are ahead of the current Expo/React
      // Native ecosystem: refs/immutability mistake native animation values
      // for ordinary React refs, while set-state-in-effect rejects intentional
      // subscription initialisation. Keep the core hooks and dependency rules
      // enabled while avoiding those framework false positives.
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
])
