import raw from '../assets/world/countries-50m.json?raw';

/** Natural Earth 1:50m borders (public domain), packaged as TopoJSON by world-atlas. */
export type Ring = Array<[lon: number, lat: number]>;
export interface Country {
  name: string;
  /** Polygons, each an outer ring followed by its holes. Longitudes run past 180 where land crosses the date line. */
  polys: Ring[][];
  /** Centre of the largest landmass. */
  lon: number;
  lat: number;
  /** Rough size of the largest landmass, in square degrees at the equator. */
  area: number;
  box: [w: number, s: number, e: number, n: number];
}

interface Topo {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: Array<Array<[number, number]>>;
  objects: { countries: { geometries: Array<{ type: string | null; arcs: number[][] | number[][][]; properties: { name: string } }> } };
}

function ringStats(r: Ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const k = r[j][0] * r[i][1] - r[i][0] * r[j][1];
    a += k; x += (r[j][0] + r[i][0]) * k; y += (r[j][1] + r[i][1]) * k;
  }
  if (Math.abs(a) < 1e-9) return { lon: r[0][0], lat: r[0][1], area: 0 };
  const lat = y / (3 * a);
  return { lon: x / (3 * a), lat, area: Math.abs(a / 2) * Math.cos((lat * Math.PI) / 180) };
}

export function decodeCountries(json: string): Country[] {
  const t = JSON.parse(json) as Topo;
  const { scale, translate } = t.transform;
  const arcs = t.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]): [number, number] => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  });
  const ring = (ids: number[]): Ring => {
    const pts = ids.flatMap((id, i) => {
      const arc = id < 0 ? [...arcs[~id]].reverse() : arcs[id];
      return i ? arc.slice(1) : arc;
    });
    let turn = 0;
    return pts.map(([x, y], i): Ring[number] => {
      const step = i ? x - pts[i - 1][0] : 0;
      if (step > 180) turn -= 360;
      else if (step < -180) turn += 360;
      return [x + turn, y];
    });
  };
  return t.objects.countries.geometries.filter((g) => g.type).map((g) => {
    const polys = (g.type === 'Polygon' ? [g.arcs as number[][]] : (g.arcs as number[][][])).map((p) => p.map(ring));
    const main = polys.map((p) => ringStats(p[0])).reduce((a, b) => (b.area > a.area ? b : a));
    if (main.lon > 180) main.lon -= 360;
    const box: Country['box'] = [540, 90, -540, -90];
    for (const p of polys) for (const [x, y] of p[0]) {
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    return { name: g.properties.name, polys, ...main, box };
  });
}

let cache: Country[] | null = null;
export const countries = () => (cache ??= decodeCountries(raw));

const inRing = (r: Ring, lon: number, lat: number) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i];
    if (ay > lat !== by > lat && lon < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

export function countryAt(list: readonly Country[], lon: number, lat: number): Country | null {
  return list.find((c) => lat >= c.box[1] && lat <= c.box[3] && [lon, lon - 360, lon + 360].some((x) => x >= c.box[0] && x <= c.box[2]
    && c.polys.some((p) => inRing(p[0], x, lat) && !p.slice(1).some((h) => inRing(h, x, lat))))) ?? null;
}

/** Angle in degrees between two places along the surface of the globe. */
export function arcDegrees(aLon: number, aLat: number, bLon: number, bLat: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2
    + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h)))) / r;
}
