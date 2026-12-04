#!/usr/bin/env python3
"""
Builds src/appbuilder/assets/admin1/<ISO2>.json - first-level admin regions
(states, provinces, prefectures) per country for the choropleth "regions" mode.

Source: Natural Earth 1:10m admin-1 states/provinces (public domain), pinned to
the same natural-earth-vector commit as assets/countries.json. Not run in the
build: the generated files are committed. Run by hand when the source changes:

  curl -L -o ne.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/<commit>/geojson/ne_10m_admin_1_states_provinces.geojson
  npm install --prefix /tmp/ms mapshaper@0.6          # build-time tool only (MPL-2.0), never bundled
  python3 scripts/admin1-regions.py ne.geojson /tmp/ms/node_modules/.bin/mapshaper src/appbuilder/assets/admin1 src/appbuilder/assets/countries.json

Simplification: mapshaper Douglas-Peucker with shared borders kept (no gaps
between neighbours), interval by country size (small countries keep more
detail), coordinates rounded. Output per country: { country, focus, regions }
- focus = the country's focusBounds from countries.json (the main body, e.g.
mainland France), regions in the CountryShape form the choropleth already
draws (id, name, aliases, path in lon / -lat, bounds).
"""
import json
import math
import os
import subprocess
import sys
import tempfile
from collections import defaultdict

src, mapshaper, out_dir, countries_json = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
focus_of = {}
for c in json.load(open(countries_json, encoding='utf-8')):
    for a in c.get('aliases', []):
        if len(a) == 2 and a.isalpha():
            focus_of[a.upper()] = [round(v, 3) for v in (c.get('focusBounds') or c['bounds'])]

# (upper bound of country area in km2, simplify interval in m, coordinate decimals)
TIERS = [(60_000, 300, 3), (700_000, 1_000, 3), (3_000_000, 2_500, 2), (float('inf'), 6_000, 2)]

# Regions whose alternate (translated) names collide with common given names: a
# region alias must not match a person's name in a data column. For these, only
# the ISO code, the short code, the HASC code and the primary name become aliases.
PRIMARY_NAME_ONLY = {'MT-25'}

data = json.load(open(src, encoding='utf-8'))
by_country = defaultdict(list)
for f in data['features']:
    iso = f['properties'].get('iso_a2')
    if isinstance(iso, str) and len(iso) == 2 and iso.isalpha():
        by_country[iso.upper()].append(f)




def tier_of(iso):
    return next(i for i, (limit, _, _) in enumerate(TIERS) if area[iso] <= limit)


def ring_path(ring, k):
    pts = []
    for x, y in ring:
        p = f'{round(x, k):g},{round(-y, k):g}'
        if not pts or pts[-1] != p:
            pts.append(p)
    if len(pts) < 3:
        return ''
    return 'M' + 'L'.join(pts) + 'Z'


def polygons(geom):
    if geom is None:
        return []
    if geom['type'] == 'Polygon':
        return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon':
        return geom['coordinates']
    return []


def ring_area_km2(ring):
    # shoelace on an equirectangular plane scaled by cos(latitude): good enough to pick a tier
    a = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        a += (x0 * math.cos(math.radians(y0)) * 111.32) * (y1 * 110.57) - (x1 * math.cos(math.radians(y1)) * 111.32) * (y0 * 110.57)
    return abs(a) / 2


# the source's area_sqkm is 0 for many regions, so the area is measured from the outer rings
area = {iso: sum(ring_area_km2(poly[0]) for f in fs for poly in polygons(f['geometry'])) for iso, fs in by_country.items()}


def aliases_of(p):
    iso2 = (p.get('iso_3166_2') or '').strip()
    out = [iso2]
    if '-' in iso2:
        out.append(iso2.split('-', 1)[1])
    keys = ('code_hasc', 'name') if iso2.upper() in PRIMARY_NAME_ONLY else \
        ('code_hasc', 'name', 'name_en', 'name_de', 'name_fr', 'name_it')
    for key in keys:
        v = (p.get(key) or '').strip()
        if v:
            out.append(v)
    seen, uniq = set(), []
    for a in out:
        k = a.upper()
        if a and k not in seen:
            seen.add(k)
            uniq.append(a)
    return uniq


os.makedirs(out_dir, exist_ok=True)
total = 0
with tempfile.TemporaryDirectory() as tmp:
    for ti, (_, interval, decimals) in enumerate(TIERS):
        members = [iso for iso in by_country if tier_of(iso) == ti]
        if not members:
            continue
        tier_in = os.path.join(tmp, f'tier{ti}.json')
        json.dump({'type': 'FeatureCollection', 'features': [f for iso in members for f in by_country[iso]]}, open(tier_in, 'w'))
        tier_out = os.path.join(tmp, f'tier{ti}-s.json')
        subprocess.run([mapshaper, tier_in, '-simplify', 'dp', f'interval={interval}', 'keep-shapes',
                        '-o', 'format=geojson', f'precision={10 ** -decimals}', tier_out], check=True, capture_output=True)
        simplified = json.load(open(tier_out, encoding='utf-8'))
        per = defaultdict(list)
        for f in simplified['features']:
            per[f['properties']['iso_a2'].upper()].append(f)
        for iso, fs in per.items():
            regions, used = [], defaultdict(int)
            for f in fs:
                p = f['properties']
                parts, xs, ys = [], [], []
                for poly in polygons(f['geometry']):
                    for ring in poly:
                        d = ring_path(ring, decimals)
                        if d:
                            parts.append(d)
                            xs += [c[0] for c in ring]
                            ys += [-c[1] for c in ring]
                if not parts:
                    continue
                al = aliases_of(p)
                for a in al:
                    used[a.upper()] += 1
                regions.append({'id': p.get('iso_3166_2') or p.get('adm1_code'), 'name': p.get('name') or p.get('name_en') or '',
                                'aliases': al, 'path': ''.join(parts),
                                'bounds': [round(min(xs), decimals), round(min(ys), decimals), round(max(xs), decimals), round(max(ys), decimals)]})
            # an alias two regions share (a postal code, a repeated name) would guess - leave it out
            for r in regions:
                r['aliases'] = [a for a in r['aliases'] if used[a.upper()] == 1 or a == r['id']]
            regions.sort(key=lambda r: r['id'])
            target = os.path.join(out_dir, f'{iso}.json')
            with open(target, 'w', encoding='utf-8') as fh:
                json.dump({'country': iso, 'focus': focus_of.get(iso), 'regions': regions}, fh, ensure_ascii=False, separators=(',', ':'))
            total += os.path.getsize(target)
print(f'{len(os.listdir(out_dir))} files, {total / 1024:.0f} KB')
