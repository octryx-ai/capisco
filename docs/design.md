# Design

Capisco has one design. Every screen, in the core and in modules, uses the same building blocks so the product
looks and works the same everywhere. A test (`frontend/src/components/ui/__tests__/foundryDesign.test.ts`) fails
when new code uses the old primitives.

## Page

- **Page header** (`PageHeader` from `components/ui`): title, info icon with the description as tooltip, count badge,
  search, filters and the actions on the right (icon button for refresh, one primary button for the main action).
- No paragraphs of explanation on a page. A short description goes into the header's info tooltip; a field gets at
  most a short hint.
- Tabs (`Tabs`) below the header when a page has several areas; the active tab's actions move into the header.

## Lists

- Tables are `cx-table-card` with `cx-table`: upper-case column headers, the name in the first column, numbers
  right-aligned with tabular figures, a quiet single line when empty.
- Row actions are icon buttons (`cx-btn cx-btn--icon`) with a tooltip and an accessible name; delete uses the danger
  style. A row action with a word (e.g. Connect) is a small `cx-btn`.
- States are `cx-badge` in the tone of their meaning (ok, warn, danger, neutral).
- Show names, never internal ids: workspaces, records and connections appear by their name.

## Forms

- Create and edit happen in a dialog (`CxDialog`) with sections (`CxDialogSection`), a field grid (`CxFieldGrid`)
  and fields (`CxField`) using `cx-dlg-input`. Cancel and the primary action sit in the dialog footer.
- Pick lists instead of typing ids: module fields use `SELECT` options written `value|label` or the `WORKSPACE`
  type, which renders a workspace picker.
- Results of an action are a toast; a result with a preview or details opens a small dialog.

## Modules

Module screens are rendered by the core from their description (`ModuleSection`), so a module gets this design
without its own frontend code. Labels and hints come from the module's i18n seeds and stay short.
