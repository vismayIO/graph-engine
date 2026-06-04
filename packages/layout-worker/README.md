# @ge/layout-worker

Runs graph layout off the main thread via a `Worker` + [Comlink](https://github.com/GoogleChromeLabs/comlink), transferring result buffers to the caller with zero-copy `ArrayBuffer` ownership transfer.

## Install

```jsonc
{ "dependencies": { "@ge/layout-worker": "workspace:*" } }
```

## Exports

| Export | Kind | Signature | Description |
|---|---|---|---|
| `LayoutSupervisor` | `class` | `new LayoutSupervisor()` | Lazily spawns a layout `Worker`, proxies calls via Comlink, and returns zero-copied `LayoutResult` buffers. |
| `LayoutSupervisor#execute` | method | `execute(input: HierarchyInput): Promise<LayoutResult>` | Runs radial-cluster layout in the worker; returned typed arrays are transferred (detached in the worker). |
| `LayoutSupervisor#terminate` | method | `terminate(): void` | Releases the Comlink proxy and terminates the underlying worker. |
| `WorkerApi` | `interface` | `{ execute(input: HierarchyInput): LayoutResult }` | The Comlink-exposed API surface of the worker script (type-only export). |

`LayoutSupervisor` is **DOM-free** at import time — it references `Worker` only at the first `execute()` call, so importing it in Node.js / Bun test environments does not throw.

## Usage

```ts
import { LayoutSupervisor } from '@ge/layout-worker';
import type { HierarchyInput } from '@ge/contracts';

const supervisor = new LayoutSupervisor();

const input: HierarchyInput = { /* ... */ };
const result = await supervisor.execute(input);
// result.positions and result.edgeIndex are zero-copied Float64Array / Uint32Array

supervisor.terminate(); // clean up when done
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/layout-d3` — npm: `comlink ^4.4.1`
