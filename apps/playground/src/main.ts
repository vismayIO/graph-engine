// Playground = thin CONSUMER of the framework-agnostic @ge/graph public API.
// All engine wiring (layout, render, collapse/expand, drag, animation) lives in the
// GraphController; this file just mounts it and reflects events into a HUD + tooltip.
import { GraphController } from '@ge/graph';
import folderSvg from 'lucide-static/icons/folder.svg?raw';
import starSvg from 'lucide-static/icons/star.svg?raw';
import rocketSvg from 'lucide-static/icons/rocket.svg?raw';
import databaseSvg from 'lucide-static/icons/database.svg?raw';
import boxSvg from 'lucide-static/icons/box.svg?raw';
import cpuSvg from 'lucide-static/icons/cpu.svg?raw';
import globeSvg from 'lucide-static/icons/globe.svg?raw';
import zapSvg from 'lucide-static/icons/zap.svg?raw';

const params = new URLSearchParams(location.search);
const N = Math.max(2, Number.parseInt(params.get('n') ?? '2000', 10));
const BRANCHING = Number.parseInt(params.get('b') ?? '4', 10);

// build a balanced hierarchy as a flat parentIndex array
const parentIndex = new Int32Array(N);
parentIndex[0] = -1;
for (let i = 1; i < N; i++) parentIndex[i] = Math.floor((i - 1) / BRANCHING);

// demo custom icons from the lucide library (SVG → recolored for the dark bg → data-URI).
// Icons REPLACE the node circle; nodes without one keep the circle.
function lucideDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/currentColor/g, '#cfe3ff'))}`;
}
const LUCIDE: Record<string, string> = {
  folder: folderSvg,
  star: starSvg,
  rocket: rocketSvg,
  database: databaseSvg,
  box: boxSvg,
  cpu: cpuSvg,
  globe: globeSvg,
  zap: zapSvg,
};
const iconRegistry: Record<string, string> = {};
for (const name of Object.keys(LUCIDE)) iconRegistry[name] = lucideDataUri(LUCIDE[name]!);
const iconNames = Object.keys(LUCIDE);
const icons: (string | undefined)[] = new Array<string | undefined>(N);
icons[0] = 'folder'; // root
for (let i = 1; i < N; i++) icons[i] = i % 3 === 0 ? iconNames[i % iconNames.length] : undefined;

const stage = document.getElementById('stage') as HTMLDivElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const tip = document.createElement('div');
tip.id = 'tip';
document.body.appendChild(tip);

const graph = new GraphController(stage, { parentIndex, icons }, { nodeSpacing: 16, icons: iconRegistry });

let lastAction = '—';
let hoverName: string | null = null;
function renderHud(): void {
  hud.textContent =
    `radial dendrogram · ${N} nodes\n` +
    `last: ${lastAction}   hover: ${hoverName ?? '—'}\n` +
    `dblclick node = collapse/expand subtree · drag node = move (pinned)\n` +
    `click = select · drag background = pan · wheel = zoom`;
}

// track cursor for tooltip placement (the controller owns gestures; we only position the tip)
let cx = 0;
let cy = 0;
stage.addEventListener('pointermove', (e) => {
  cx = e.clientX;
  cy = e.clientY;
});

graph.on<{ id: number; name: string } | null>('hover', (p) => {
  if (p === null) {
    hoverName = null;
    tip.style.display = 'none';
  } else {
    hoverName = p.name;
    tip.textContent = p.name;
    tip.style.display = 'block';
    tip.style.left = `${cx + 14}px`;
    tip.style.top = `${cy + 14}px`;
  }
  renderHud();
});
graph.on<{ id: number }>('collapse', (p) => {
  lastAction = `collapsed n${p.id}`;
  renderHud();
});
graph.on<{ id: number }>('expand', (p) => {
  lastAction = `expanded n${p.id}`;
  renderHud();
});
graph.on<{ id: number; x: number; y: number }>('nodedrag', (p) => {
  lastAction = `moved n${p.id}`;
  renderHud();
});
graph.on('ready', () => renderHud());

renderHud();
