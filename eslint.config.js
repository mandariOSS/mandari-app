// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // Paketeinstiege, die alles mitbringen: alle 1.700 Icons, alle 18 Schriftschnitte (siehe src/ui/icons.ts)
    files: ['src/**'],
    ignores: ['src/ui/icons.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'lucide-react-native', message: 'Icons aus @/ui/icons importieren.' },
            { name: '@expo-google-fonts/inter', message: 'Schnitt einzeln importieren, etwa @expo-google-fonts/inter/400Regular.' },
          ],
        },
      ],
    },
  },
]);
