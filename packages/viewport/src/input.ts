import type { PointerLikeEvent } from '@ge/contracts';
import type { Camera } from './camera.js';

const ZOOM_SENSITIVITY = 0.001;

/**
 * DOM-free input controller. Maintains pointer drag state and maps
 * PointerLikeEvents onto Camera mutations. No addEventListener calls here —
 * the application layer is responsible for bridging DOM events to this class.
 */
export class InputController {
  private _dragging = false;
  private _lastX = 0;
  private _lastY = 0;

  /**
   * Process a single pointer event and apply the corresponding camera mutation.
   * Call this from your DOM event handler after converting the native event to
   * a PointerLikeEvent.
   */
  apply(event: PointerLikeEvent, camera: Camera): void {
    switch (event.type) {
      case 'down': {
        this._dragging = true;
        this._lastX = event.x;
        this._lastY = event.y;
        break;
      }
      case 'move': {
        if (this._dragging && event.buttons !== 0) {
          const dx = event.x - this._lastX;
          const dy = event.y - this._lastY;
          camera.pan(dx, dy);
        }
        this._lastX = event.x;
        this._lastY = event.y;
        break;
      }
      case 'up': {
        this._dragging = false;
        break;
      }
      case 'wheel': {
        const delta = event.deltaY ?? 0;
        // Exponential factor is always > 0 — avoids scale=0 / negative (mirrored) scale
        // on large deltaY. Negative deltaY (scroll up) → factor > 1 (zoom in).
        const factor = Math.exp(-delta * ZOOM_SENSITIVITY);
        camera.zoom(factor, event.x, event.y);
        break;
      }
    }
  }
}
