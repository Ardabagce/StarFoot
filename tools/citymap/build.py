#!/usr/bin/env python3
"""Gerçek şehir haritası üretici (OpenStreetMap → oyunun gece stilinde SVG katmanları).

Kullanım: python3 tools/citymap/build.py <osm.json> <lat> <lon> <cikti.json>
  osm.json : Overpass çıktısı (coastline, water, river, yollar, park, orman, stadyum, plaj, semt adları)
  lat/lon  : harita merkezi
Çıktı: oyun koordinatlarında (W=2400, H=2600, 1 birim ≈ 5 m) sadeleştirilmiş katmanlar ve önemli noktalar.
Harita verisi © OpenStreetMap katkıcıları (ODbL).
"""
import json, math, sys
from shapely.geometry import LineString, Polygon, Point, box, MultiPolygon
from shapely.ops import polygonize, unary_union, linemerge

W, H, UNIT_M = 2400, 2600, 5.0


def main(src, lat0, lon0, out):
    d = json.load(open(src))
    mx = 111320 * math.cos(math.radians(lat0)) / UNIT_M  # birim / derece boylam
    my = 110540 / UNIT_M
    P = lambda lon, lat: ((lon - lon0) * mx + W / 2, (lat0 - lat) * my + H / 2)
    frame = box(-60, -60, W + 60, H + 60)

    def line(g):
        return LineString([P(p['lon'], p['lat']) for p in g]) if g and len(g) > 1 else None

    def poly(g):
        if not g or len(g) < 4:
            return None
        pg = Polygon([P(p['lon'], p['lat']) for p in g])
        return pg.buffer(0) if not pg.is_valid else pg

    coast, water, river, roads, green, stad, beach, names = [], [], [], {'motorway': [], 'trunk': [], 'primary': [], 'secondary': []}, [], [], [], []
    for e in d['elements']:
        t = e.get('tags', {})
        if e['type'] == 'node':
            if t.get('place') in ('suburb', 'city') and t.get('name'):
                x, y = P(e['lon'], e['lat'])
                if 0 <= x <= W and 0 <= y <= H:
                    names.append({'n': t.get('name'), 'x': round(x), 'y': round(y), 'c': t['place'] == 'city'})
            continue
        if e['type'] == 'relation':
            if t.get('natural') == 'water':
                for m in e.get('members', []):
                    if m.get('role') == 'outer' and m.get('geometry'):
                        pg = poly(m['geometry'])
                        if pg:
                            water.append(pg)
            continue
        g = e.get('geometry')
        if t.get('natural') == 'coastline':
            ls = line(g)
            if ls:
                coast.append(ls)
        elif t.get('natural') == 'water':
            pg = poly(g)
            if pg:
                water.append(pg)
        elif t.get('waterway') == 'river':
            ls = line(g)
            if ls:
                river.append(ls)
        elif t.get('highway') in roads and t.get('tunnel') not in ('yes', 'building_passage') and t.get('layer', '0').lstrip('-').isdigit() and int(t.get('layer', '0')) >= 0:
            ls = line(g)
            if ls:
                roads[t['highway']].append(ls)
        elif t.get('leisure') == 'park' or t.get('landuse') in ('forest', 'cemetery', 'grass') or t.get('natural') == 'wood':
            pg = poly(g)
            if pg and pg.area > 400:
                green.append(pg)
        elif t.get('leisure') == 'stadium':
            pg = poly(g)
            if pg:
                stad.append(pg)
        elif t.get('natural') == 'beach':
            pg = poly(g)
            if pg:
                beach.append(pg)

    # ---- deniz: kıyı çizgileri + çerçeve ile yüzleri oluştur; OSM'de su kıyının sağ tarafındadır ----
    merged = linemerge(unary_union(coast)) if coast else None
    clines = list(merged.geoms) if merged is not None and merged.geom_type == 'MultiLineString' else ([merged] if merged is not None else [])
    faces = list(polygonize(unary_union(clines + [frame.exterior])))
    sea = []
    for f in faces:
        if not f.intersects(frame):
            continue
        rp = f.representative_point()
        best, side = 1e18, 0
        for cl in clines:
            dd = cl.distance(rp)
            if dd < best:
                pos = cl.project(rp)
                a = cl.interpolate(max(0, pos - 2)); b = cl.interpolate(min(cl.length, pos + 2))
                cross = (b.x - a.x) * (rp.y - a.y) - (b.y - a.y) * (rp.x - a.x)
                best, side = dd, cross
        # SVG'de y aşağı: sağ taraf cross > 0
        if side > 0:
            sea.append(f)
    seaU = unary_union(sea + [w for w in water if w.area > 3000]).intersection(frame) if sea or water else None

    def pth(geom, tol):
        if geom is None or geom.is_empty:
            return ''
        geom = geom.simplify(tol, preserve_topology=True)
        out = []
        gs = getattr(geom, 'geoms', [geom])
        for g in gs:
            if g.geom_type == 'Polygon':
                for ring in [g.exterior] + list(g.interiors):
                    cs = list(ring.coords)
                    if len(cs) < 3:
                        continue
                    out.append('M' + 'L'.join(f'{round(x)} {round(y)}' for x, y in cs) + 'Z')
            elif g.geom_type in ('LineString',):
                cs = list(g.coords)
                if len(cs) > 1:
                    out.append('M' + 'L'.join(f'{round(x)} {round(y)}' for x, y in cs))
            elif hasattr(g, 'geoms'):
                out.append(pth(g, tol))
        return ''.join(out)

    clip = lambda gs: unary_union(gs).intersection(frame) if gs else None
    layers = {
        'sea': pth(seaU, 2.5),
        'green': pth(clip(green), 3),
        'beach': pth(clip(beach), 2),
        'river': pth(clip(river), 2),
        'stadium': pth(clip(stad), 1.5),
    }
    for k in roads:
        layers[k] = pth(clip(roads[k]), 2 if k in ('motorway', 'trunk') else 2.5)
    pts = {}
    if stad:
        c = max(stad, key=lambda p: p.area).centroid
        pts['stadium'] = [round(c.x), round(c.y)]
    if beach:
        c = max(beach, key=lambda p: p.area).centroid
        pts['beach'] = [round(c.x), round(c.y)]
    city = next((n for n in names if n['c']), None)
    if city:
        pts['center'] = [city['x'], city['y']]
    json.dump({'W': W, 'H': H, 'lat': lat0, 'lon': lon0, 'layers': layers, 'pts': pts, 'names': names,
               'credit': '© OpenStreetMap'}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('ok', out, {k: len(v) for k, v in layers.items()}, pts, len(names))


if __name__ == '__main__':
    main(sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4])
