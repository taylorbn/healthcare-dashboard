import js from '@eslint/js'
import prettierConfig from 'eslint-config-prettier'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'src/routeTree.gen.ts'] },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      jsxA11y.flatConfigs.recommended,
    ],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Route modules export `Route` next to a local page component. With the
    // router plugin's autoCodeSplitting (vite.config.ts) the component is split
    // into its own module, so Fast Refresh still works.
    files: ['src/routes/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Vendored shadcn code: Prettier-formatted but otherwise as the CLI writes it,
    // so `shadcn add --overwrite` stays a clean update. Relax only the rules
    // upstream trips; our own code keeps the full rule set.
    files: ['src/components/ui/**/*.tsx', 'src/hooks/use-mobile.ts'],
    rules: {
      'react-refresh/only-export-components': 'off', // co-exports variants (buttonVariants)
      'jsx-a11y/anchor-has-content': 'off', // PaginationLink receives content via props
      'react-hooks/purity': 'off', // SidebarMenuSkeleton's random width
      'react-hooks/set-state-in-effect': 'off', // useIsMobile's initial sync
    },
  },
  prettierConfig,
)
