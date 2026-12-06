import type { LineIcon } from './lineIcons';

/** Sites, equipment and measurements (Lucide line glyphs, ISC licence) on the 24 grid of the other line icons. */
export const EQUIPMENT_LINE_ICONS: Record<string, LineIcon> = {
  factory: {
    label: 'Factory (site)',
    group: 'entity',
    glyph:
      '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>' +
      '<path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/>'
  },
  cog: {
    label: 'Cog (equipment)',
    group: 'entity',
    glyph:
      '<path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"/><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/><path d="M12 2v2"/>' +
      '<path d="M12 22v-2"/><path d="m17 20.66-1-1.73"/><path d="M11 10.27 7 3.34"/><path d="m20.66 17-1.73-1"/><path d="m3.34 7 1.73 1"/>' +
      '<path d="M14 12h8"/><path d="M2 12h2"/><path d="m20.66 7-1.73 1"/><path d="m3.34 17 1.73-1"/><path d="m17 3.34-1 1.73"/>' +
      '<path d="m11 13.73-4 6.93"/>'
  },
  line: {
    label: 'Line (process step)',
    group: 'entity',
    glyph: '<rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/>'
  },
  warehouse: {
    label: 'Warehouse',
    group: 'entity',
    glyph:
      '<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>' +
      '<path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>'
  },
  wrench: {
    label: 'Wrench (maintenance)',
    group: 'entity',
    glyph:
      '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 ' +
      '6 0 0 1 7.94-7.94l-3.76 3.76z"/>'
  },
  gauge: { label: 'Gauge (sensor)', group: 'entity', glyph: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>' },
  energy: { label: 'Energy', group: 'entity', glyph: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
  temperature: { label: 'Temperature', group: 'entity', glyph: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>' }
};
