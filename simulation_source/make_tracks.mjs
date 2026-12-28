// Finds the copper tracks for the 3D board once and saves them in tracks.json. Run it again if the holes or the track search in board.js change:
// npx esbuild make_tracks.mjs --bundle --platform=node --format=esm --outfile=t.mjs && node t.mjs
import fs from 'node:fs';
import { layout, routeTracks } from './board.js';
import DATA from './data.json';

const holes = DATA.points.slice(1), { tracks, vias } = routeTracks(holes, layout(holes).pads);
const corners = (path) => path.filter(([x, y], i) => { const a = path[i - 1], b = path[i + 1]; return !a || !b || (x - a[0]) * (b[1] - y) !== (y - a[1]) * (b[0] - x); });      // points in the middle of a straight line are not needed
fs.writeFileSync('tracks.json', JSON.stringify({ holes: holes.join(), tracks: tracks.map((t) => ({ path: corners(t.path), wide: t.wide })), vias: vias.map(({ x, y }) => ({ x, y })) }));
console.log(tracks.length, 'tracks saved');
