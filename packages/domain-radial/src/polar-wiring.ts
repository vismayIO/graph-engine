/**
 * Registers the CANONICAL PolarIndex and PolarCuller stubs (from @ge/spatial-index
 * and @ge/viewport) into the core extension registry under 'spatial-index'/'polar'
 * and 'culler'/'polar'.
 *
 * Call registerPolarExtensions() once at application startup (before Engine is
 * constructed) so the registry can resolve the polar variants on demand.
 *
 * Note: it intentionally registers the canonical stubs (which throw NotImplemented
 * on query) rather than redefining local ones — a local "mark everything visible"
 * culler would silently disable culling if ever resolved.
 */
import { register } from '@ge/core';
import { PolarIndex } from '@ge/spatial-index';
import { PolarCuller } from '@ge/viewport';

let registered = false;

/** Register the polar spatial-index and culler stubs into the core registry. Idempotent. */
export function registerPolarExtensions(): void {
  if (registered) return;
  register('spatial-index', 'polar', PolarIndex);
  register('culler', 'polar', PolarCuller);
  registered = true;
}
