/**
 * English default texts of the static check messages; the translation comes from the database.
 * Every sentence says WHAT TO DO, not just what is wrong.
 */
export const STATIC_FINDING_TEXTS: Record<string, string> = {
  'pageCheck.static.placeholderWithoutSource':
    'Tile "{{tile}}" uses the placeholder {{placeholder}}, but nothing on this page supplies a value. '
    + 'Add a filter bar or input tile with that name, or take the placeholder out of the query.',
  'pageCheck.static.templateNotFilledIn':
    'Tile "{{tile}}" still carries the query template it was created with ("… FROM table …"). '
    + 'Replace it with the real query — as it stands the database rejects it.',
  'pageCheck.static.tileWithoutQuery':
    'Tile "{{tile}}" ({{type}}) has neither a data source nor a query and will stay empty. '
    + 'Pick a data source and write its query, or remove the tile.',
  'pageCheck.static.tileWithoutSql':
    'Tile "{{tile}}" ({{type}}) has a data source but no query. Write the query, or remove the tile.',
  'pageCheck.static.tileWithoutDataset':
    'Tile "{{tile}}" ({{type}}) has a query but no data source to run it against. Pick one in the tile settings.',
  'pageCheck.static.fieldNotSet':
    'Tile "{{tile}}" ({{type}}) has a query, but the field mapping it needs is missing: {{fields}}. '
    + 'It stays empty until those settings name columns the query returns.',
  'pageCheck.static.fieldNotInQuery':
    'Tile "{{tile}}" ({{type}}) reads the column(s) {{fields}}, which its query does not return — '
    + 'it stays empty. Rename them to columns the query returns, or add them to the query.',
  'pageCheck.static.fieldSourceEqualsTarget':
    'In tile "{{tile}}" both {{source}} and {{target}} point at "{{field}}", so every row flows to itself. '
    + 'Self-references cannot be drawn and are skipped — point them at two different columns.',
  'pageCheck.static.columnWithoutData':
    'Tile "{{tile}}" shows {{visible}} columns, but its query returns {{returned}} — '
    + '{{count}} column(s) stay empty for every row: {{columns}}. '
    + 'Add them to the query, or take them out of the column settings.',
  'pageCheck.static.tileWithoutContent':
    'Tile "{{tile}}" has an empty template ({{field}}) — it shows its heading and nothing else. '
    + 'Fill the template in, or remove the tile.',
  'pageCheck.static.eventWithoutSender':
    'Tile "{{tile}}" waits for the row selection "{{event}}", but no tile on this page sends it. '
    + 'Add a table (or tree, graph, list) that publishes a selection, or give the tile its own query.',
  'pageCheck.static.targetPageMissing':
    'The link on "{{where}}" in tile "{{tile}}" opens page {{target}}, which does not exist. '
    + 'Point it at an existing page, or remove the link.',
  'pageCheck.static.targetPageNotPublished':
    'The link on "{{where}}" in tile "{{tile}}" opens "{{target}}", which has never been published — '
    + 'users land on an empty page. Publish the target, or remove the link.',
  'pageCheck.static.linkFieldMissing':
    'The link in tile "{{tile}}" passes {{fields}} on to the target page, but no query on this page '
    + 'returns that column. The link opens the target without the value, so it stays unfiltered. '
    + 'Add the column to the query, or pass one the query returns.',
  'pageCheck.static.rawHeader':
    'Tile "{{tile}}" shows raw database column names as headers ({{count}}): {{columns}}. '
    + 'Give those columns a readable title in the column settings.',
  'pageCheck.static.translationMissing':
    'The text key "{{key}}" has no translation in {{languages}} — users see the bare key. '
    + 'Add the translation, or use plain text.',
  'pageCheck.static.noWayIn':
    'No menu entry and no link from another page leads to "{{page}}". That is fine for a detail page '
    + 'that is meant to open from a link — otherwise nobody will find it.',
  'pageCheck.static.drawerMissing':
    'Tile "{{tile}}" opens or closes the drawer "{{drawer}}", but no container on this page has that id '
    + 'with the presentation "Drawer" — the click does nothing. Correct the id, or set that container\'s '
    + 'presentation to Drawer.'
};
