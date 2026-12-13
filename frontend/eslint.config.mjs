import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [{
  files: ['src/**/*.{js,jsx}'],
  languageOptions: {
    parserOptions: { ecmaFeatures: { jsx: true } },
    globals: { ...globals.browser, process: 'readonly', require: 'readonly' }
  },
  plugins: { react, 'react-hooks': hooks },
  rules: {
    'react/jsx-uses-react': 'error',
    'react/jsx-uses-vars': 'error',
    'react/jsx-no-undef': 'error',
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',
    'no-undef': 'error',
    'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }]
  }
}, {
  files: ['src/**/*.test.{js,jsx}'],
  languageOptions: { globals: { ...globals.jest, global: 'readonly' } }
}];
