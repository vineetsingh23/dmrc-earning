# React + TypeScript + Vite

## Windows desktop installation

Install dependencies with `npm install`, then run `npm run package:desktop`. The Windows NSIS installer is written to `release/`. During installation, choose the destination folder in the installer wizard.

To build and launch the Electron app locally without creating an installer, run `npm run desktop`. The standard web build remains available with `npm run build`.

## Browser installation and offline use

Deploy the contents of `dist` from `npm run build` to a secure HTTPS origin. Open that URL in a supported desktop browser (for example, Chrome or Edge) and use the browser's Install app action to install DMRC Station Earnings as a PWA. Localhost is also a secure origin for testing.

The service worker caches the application shell after its first successful online load. Register data is stored separately in the browser's IndexedDB and remains available in the installed PWA on that device. Updates are offered in the app so you can choose when to reload. A `file://` page cannot register a service worker; Electron is packaged separately using the Windows installer steps above.

The manifest includes 192×192 and 512×512 PNG icons for desktop installation. No Dexie dependency is needed; the app uses the browser's native IndexedDB API.

## Data and appearance

Register data is stored in the current browser and is not shared across devices or browsers. The first launch imports previously saved data from this browser's local storage. Data that exists only in the old Supabase database is not migrated by this change and remains in Supabase. The selected light/dark theme is saved in the browser.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
# button txt 

 ## Side bar list

 dashboard
 shift entry
 tvm entry
 penalty
 outstanding
 outsource earning
 final earning
 morning report
 user guide
 