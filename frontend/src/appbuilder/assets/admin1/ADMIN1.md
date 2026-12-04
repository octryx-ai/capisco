First-level admin regions (states, provinces, prefectures) per country, one file per ISO 3166-1 alpha-2 code, for the
choropleth "regions" mode. Loaded lazily: a page only fetches the file of the country it shows (own build chunk, same
origin - no external request).

Source: Natural Earth 1:10m admin-1 states/provinces, downloaded 2026-11-05.
https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_admin_1_states_provinces.geojson
Original GeoJSON SHA256: 22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5
Public domain: https://www.naturalearthdata.com/about/terms-of-use/

Built with frontend/scripts/admin1-regions.py (mapshaper 0.6, build-time only, not bundled): Douglas-Peucker with shared
borders kept, interval 300 m / 1 km / 2.5 km / 6 km by country size, coordinates rounded to 0.001 / 0.01 degrees.
240 files, about 4.4 MB raw / 1.4 MB gzip in total; typical country 10-130 KB (US 58 KB, JP 70 KB).
Format: { country, focus (main body bounds from countries.json), regions: [{ id (ISO 3166-2), name, aliases, path, bounds }] },
paths in longitude / negative latitude like countries.json. Aliases are ISO 3166-2 (US-CA), its suffix (CA), HASC (US.CA)
and names (the local and English name plus the translations Natural Earth carries for a few languages); an alias two regions of a country share is dropped, never guessed.
Natural Earth shows de facto boundaries; the outlines are reference shapes, not exact positions.
