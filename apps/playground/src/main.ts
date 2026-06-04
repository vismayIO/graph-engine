// Playground = thin CONSUMER of the framework-agnostic @ge/graph public API.
// All engine wiring (layout, render, collapse/expand, drag, animation) lives in the
// GraphController; this file just mounts it and reflects events into a HUD + tooltip.
import { GraphController } from '@ge/graph';

const params = new URLSearchParams(location.search);
const N = Math.max(2, Number.parseInt(params.get('n') ?? '2000', 10));
const BRANCHING = Number.parseInt(params.get('b') ?? '4', 10);

// build a balanced hierarchy as a flat parentIndex array
const parentIndex = new Int32Array(N);
parentIndex[0] = -1;
for (let i = 1; i < N; i++) parentIndex[i] = Math.floor((i - 1) / BRANCHING);

const stage = document.getElementById('stage') as HTMLDivElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const tip = document.createElement('div');
tip.id = 'tip';
document.body.appendChild(tip);

const graph = new GraphController(stage, { parentIndex }, { nodeSpacing: 16 });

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
