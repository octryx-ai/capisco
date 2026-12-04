/**
 * The house palette: Tailwind tones are remapped so existing utility classes point at the house values; gray-400/500
 * become the muted text tone, gray-600..900 stay because they double as dark surfaces (defined in index.css). The blues
 * are three steps around the house accent; muted and blues all reach at least 4.5:1 on white, sunken and raised
 * surfaces, and white on each blue too.
 */
module.exports = {
  darkMode: 'class',
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        gray: {
          // Secondary text, whatever step somebody reached for.
          400: '#656c7a',
          500: '#656c7a',
          /*
           * The separator: border-gray-200 and bg-gray-200 use the same value as --apb-border. Otherwise two
           * neighbouring panels show slightly different edges.
           */
          200: '#e8e9ec',
        },
        blue: {
          /*
           * The tint steps, for an informational panel or a selected row.
           * Derived for the AppBuilder sweep and measured against the ink:
           * #26497f on 100 is 7.11:1, on 50 it is 8.05:1.
           */
          50:  '#eef3fb',
          100: '#dbe6f5',
          500: '#3a6bbd',  // focus rings, selected borders
          800: '#26497f',  // 45 places reached past 700 for a darker accent
          300: '#a9c2e6',  // the light variant for dark mode: 7.68:1 on blue-900
          900: '#1d3a66',  // and a few past that; 11.36:1 on white
          600: '#2f5ba8',  // the accent itself
          700: '#26497f',  // hover on the accent
        },
        // The same three greys somebody typed as slate.
        slate: {
          400: '#656c7a',
          500: '#656c7a',
        },

        /*
         * The workflow editor's node colours: six categorical hues by what a node does (flow, data, io, control,
         * people, logic) instead of one colour per node kind. All pairings (ink on tint, white on border, tint on dark
         * ground) clear 4.5:1 by a wide margin.
         */
        'node-flow': { 50: '#eef1fa', 100: '#dde3f5', 200: '#bcc6e8', 500: '#5566b5', 600: '#43539c', 700: '#36427c', 800: '#2b3563', 900: '#222a4f', 950: '#161b33' },
        'node-data': { 50: '#eaf5f4', 100: '#d4ebe8', 200: '#a9d6d1', 500: '#3d8f88', 600: '#2f736d', 700: '#255b56', 800: '#1d4844', 900: '#173836', 950: '#0e2422' },
        'node-io': { 50: '#eaf3f8', 100: '#d6e7f1', 200: '#aecfe2', 500: '#3f83ab', 600: '#316989', 700: '#27536d', 800: '#1f4257', 900: '#193342', 950: '#0f212c' },
        'node-control': { 50: '#faf3e8', 100: '#f4e7d0', 200: '#e8cfa2', 500: '#a97f2e', 600: '#8a6725', 700: '#6e521d', 800: '#584117', 900: '#443212', 950: '#2c210c' },
        'node-people': { 50: '#f5eff9', 100: '#ebdff3', 200: '#d6bfe6', 500: '#8a5aad', 600: '#70478c', 700: '#59386f', 800: '#472d59', 900: '#372345', 950: '#24172d' },
        'node-logic': { 50: '#eef6ee', 100: '#dcecdc', 200: '#b9d9ba', 500: '#4d9150', 600: '#3d7440', 700: '#305c33', 800: '#264929', 900: '#1e3820', 950: '#132515' },

        /*
         * The same six hues under a neutral name for other screens that only need "these are different categories"
         * (query monitor waterfall, role badges).
         */
        'accent-1': { 50: '#eef1fa', 100: '#dde3f5', 200: '#bcc6e8', 500: '#5566b5', 600: '#43539c', 700: '#36427c', 800: '#2b3563', 900: '#222a4f', 950: '#161b33' },
        'accent-2': { 50: '#eaf5f4', 100: '#d4ebe8', 200: '#a9d6d1', 500: '#3d8f88', 600: '#2f736d', 700: '#255b56', 800: '#1d4844', 900: '#173836', 950: '#0e2422' },
        'accent-3': { 50: '#eaf3f8', 100: '#d6e7f1', 200: '#aecfe2', 500: '#3f83ab', 600: '#316989', 700: '#27536d', 800: '#1f4257', 900: '#193342', 950: '#0f212c' },
        'accent-4': { 50: '#faf3e8', 100: '#f4e7d0', 200: '#e8cfa2', 500: '#a97f2e', 600: '#8a6725', 700: '#6e521d', 800: '#584117', 900: '#443212', 950: '#2c210c' },
        'accent-5': { 50: '#f5eff9', 100: '#ebdff3', 200: '#d6bfe6', 500: '#8a5aad', 600: '#70478c', 700: '#59386f', 800: '#472d59', 900: '#372345', 950: '#24172d' },
        'accent-6': { 50: '#eef6ee', 100: '#dcecdc', 200: '#b9d9ba', 500: '#4d9150', 600: '#3d7440', 700: '#305c33', 800: '#264929', 900: '#1e3820', 950: '#132515' },

        /*
         * The semantic families, used only as tint (50/100), edge (200), solid fill with white text (600) and ink on
         * tint (700/800). The steps are chosen so every role clears 4.5:1, which Tailwind's green-600 and amber-600
         * under white text do not.
         */
        green: {
          50: '#f1f7f3', 100: '#e0efe7', 200: '#bcd9c8',
          300: '#a3d4bb', 600: '#1c7a52', 700: '#15603f', 800: '#14532d', 900: '#123524',
        },
        red: {
          50: '#fdf3f3', 100: '#fbe5e5', 200: '#f2c6c6',
          300: '#eaa9a9', 600: '#c02f2f', 700: '#9d2525', 800: '#821f1f', 900: '#4a1414',
        },
        amber: {
          50: '#fdf7ee', 100: '#f9edd6', 200: '#eedcb2',
          300: '#e7c98a', 600: '#a2670f', 700: '#84540c', 800: '#6b4409', 900: '#3d2708',
        },
        /*
         * Yellow and amber were the same warning said two ways - 81 places
         * against 290. One warning colour, so yellow points at amber.
         */
        yellow: {
          50: '#fdf7ee', 100: '#f9edd6', 200: '#eedcb2',
          300: '#e7c98a', 600: '#a2670f', 700: '#84540c', 800: '#6b4409', 900: '#3d2708',
        },
      },
      borderRadius: {
        // The house radius. Larger steps are refused by house/no-loose-chrome.
        DEFAULT: '4px',
        md: '6px',
      },
    },
  },
  plugins: [],
}
