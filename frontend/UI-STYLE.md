# Frontend UI Style Guide

This app uses React (Vite) with Tailwind CSS for a utility‑first design.

## Stack & Conventions
- Tailwind: configured via `tailwind.config.js` and `postcss.config.js`.
- Global styles: `src/index.css` imports `@tailwind base|components|utilities` and small custom rules.
- Icons: `lucide-react`. Charts: `recharts`. Flows: `reactflow`.

## Layout & Containers
- Page background: `bg-gray-50` with `min-h-screen` as needed.
- Cards/sections: `bg-white rounded-lg border border-gray-200 shadow p-4` (or `p-6` for denser views).
- Spacing: prefer `space-y-*` (vertical) and `gap-*` (flex/grid).

## Typography & Colors
- Text: `text-gray-900` (headings), `text-gray-800/700/600` (body/labels).
- Primary: Tailwind blue — buttons/links use `blue-600` hover `blue-700`, focus `ring-blue-500`.
- Status: success `green-*`, warning `amber/*yellow-*`, error `red-*`.

## Buttons (centralized)
- Use centralized utility classes defined in `src/index.css`:
  - `.btn-primary`: primary actions (blue background, white text)
  - `.btn-secondary`: neutral actions (gray background)
  - `.btn-outline`: bordered, transparent background
  - `.btn-danger`: destructive actions (red background)
  - `.btn-ghost`: low‑emphasis text buttons
  - `.btn-icon`: icon‑only buttons

- Refresh buttons: always `.btn-primary` with consistent icon sizing
  - Example: `<button className="btn-primary"><RefreshCw className="h-4 w-4 mr-2" /> Refresh</button>`

## Form Inputs (pattern)
- Inputs/selects: `block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm`.
- Labels: `block text-sm font-medium text-gray-700`.

## Loading & Empty States
- Spinner: `animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600` centered with flex utilities.
- Error box: `bg-red-50 border border-red-200 rounded-lg p-4 text-red-800`.

## Component Libraries
- Keep to Tailwind utilities + small custom CSS. Avoid introducing other UI frameworks.
- Use `lucide-react` icons and Tailwind classes for sizing/color: `className="w-4 h-4 text-gray-500"`.

## Do / Don’t
- Do: reuse the button/input patterns above and the section container recipe.
- Do: prefer Tailwind classes over hardcoded hex colors; extend the Tailwind theme if needed.
- Don’t: mix multiple UI kits or inline styles for colors.
