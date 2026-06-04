/**
 * Global extension registry (R2). Maps category -> type -> constructor so that
 * every engine subsystem (renderers, layouts, spatial indexes, etc.) can be
 * registered once at startup and resolved at wire-time without circular imports.
 *
 * `any` is confined to the single index-signature — callers cast the resolved
 * constructor to a typed interface at the call site, keeping the registry itself
 * free of coupling to concrete types.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCtor = new (...args: any[]) => unknown;

const EXTENSION_REGISTRY: Record<string, Record<string, AnyCtor>> = {};

/**
 * Register a constructor under `category` / `type`.
 * Call this once at application startup before constructing an `Engine`.
 *
 * @param category - Broad subsystem bucket, e.g. `"renderer"` or `"layout"`.
 * @param type - Concrete variant key, e.g. `"canvas2d"` or `"force"`.
 * @param Ctor - The constructor to register.
 */
export function register(category: string, type: string, Ctor: AnyCtor): void {
  if (EXTENSION_REGISTRY[category] === undefined) {
    EXTENSION_REGISTRY[category] = {};
  }
  EXTENSION_REGISTRY[category]![type] = Ctor;
}

/**
 * Resolve a constructor previously registered under `category` / `type`.
 * Returns `undefined` if no match exists; callers cast the result to the
 * expected typed interface at the call site.
 *
 * @param category - The subsystem bucket used when registering.
 * @param type - The variant key used when registering.
 */
export function get(
  category: string,
  type: string,
): AnyCtor | undefined {
  return EXTENSION_REGISTRY[category]?.[type];
}
