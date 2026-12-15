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


def main(src, lat0, lon0, out, hubs=None):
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

    aero, pitch = [], []
    coast, water, river, roads, green, stad, beach, names = [], [], [], {'motorway': [], 'trunk': [], 'primary': [], 'secondary': []}, [], [], [], []
    for e in d['elements']:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('aeroway') == 'aerodrome':
            aero.append((t.get('iata') or '', t.get('name') or '', e['lat'], e['lon'], 0))
            continue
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
        elif t.get('aeroway') == 'aerodrome':
            if g:
                la = sum(p['lat'] for p in g) / len(g); lo = sum(p['lon'] for p in g) / len(g)
                aero.append((t.get('iata') or '', t.get('name') or '', la, lo, len(g)))
        elif t.get('leisure') in ('pitch', 'sports_centre') and (t.get('leisure') == 'sports_centre' or t.get('sport') in ('soccer', 'football')):
            pg = poly(g)
            if pg and pg.area >= (250 if t.get('leisure') == 'sports_centre' else 110):
                pitch.append(pg)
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
    # stadyum adayları: önce gerçek stadyumlar (büyükten küçüğe), sonra büyük futbol sahaları ve spor kompleksleri
    cands = []
    for pg in sorted(stad, key=lambda p: -p.area) + sorted(pitch, key=lambda p: -p.area):
        c = pg.representative_point()
        if not (80 < c.x < W - 80 and 80 < c.y < H - 80):
            continue
        if seaU is not None and seaU.buffer(30).contains(c):
            continue
        if any(math.hypot(c.x - q[0], c.y - q[1]) < 110 for q in cands):
            continue
        cands.append([round(c.x), round(c.y)])
    pts['stadiums'] = cands[:60]
    # havalimanı: en büyük (IATA kodlu) havalimanının yönünde, çerçevenin kenarında
    if aero:
        ap = sorted(aero, key=lambda a: (a[0] == '', -a[4]))[0]
        ax, ay = P(ap[3], ap[2])
        if 0 <= ax <= W and 0 <= ay <= H:
            pts['air'] = [round(ax), round(ay)]
        else:
            dx, dy = ax - W / 2, ay - H / 2
            k = min((W / 2 - 110) / abs(dx) if dx else 1e9, (H / 2 - 110) / abs(dy) if dy else 1e9)
            pts['air'] = [round(W / 2 + dx * k), round(H / 2 + dy * k)]
        pts['airName'] = ap[1]
        pts['airKm'] = round(math.hypot(ax - pts['air'][0], ay - pts['air'][1]) * UNIT_M / 1000)
    hp = []
    for n, la, lo in (hubs or []):
        x, y = P(lo, la)
        if 60 < x < W - 60 and 60 < y < H - 60 and not (seaU is not None and seaU.contains(Point(x, y))):
            hp.append({'n': n, 'x': round(x), 'y': round(y)})
    pts['hubs'] = hp
    city = next((n for n in names if n['c']), None)
    if city:
        pts['center'] = [city['x'], city['y']]
    json.dump({'W': W, 'H': H, 'lat': lat0, 'lon': lon0, 'layers': layers, 'pts': pts, 'names': names,
               'credit': '© OpenStreetMap'}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('ok', out, {k: len(v) for k, v in layers.items()}, pts, len(names))


if __name__ == '__main__':
    if len(sys.argv) == 4:  # build.py <osm.json> <şehir-id> <çıktı.json>  (ayarlar cities.json'dan)
        import os
        cfg = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cities.json')))[sys.argv[2]]
        main(sys.argv[1], cfg['lat'], cfg['lon'], sys.argv[3], cfg.get('hubs'))
        d = json.load(open(sys.argv[3])); d['id'] = sys.argv[2]; d['name'] = cfg.get('name', sys.argv[2])
        json.dump(d, open(sys.argv[3], 'w'), ensure_ascii=False, separators=(',', ':'))
    else:
        main(sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4])
