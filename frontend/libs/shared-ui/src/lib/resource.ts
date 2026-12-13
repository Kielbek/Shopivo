import { computed, ResourceRef, WritableSignal } from '@angular/core';
import { SIGNAL } from '@angular/core/primitives/signals';
import { rxResource as ngRxResource } from '@angular/core/rxjs-interop';

/**
 * `rxResource` for the panel. Since Angular 20, reading `.value()` of a resource that failed throws
 * `ResourceValueError`, so one failed request froze a whole view mid-render (skeletons forever, no message).
 * Here `.value()` returns `undefined` while the resource is in its error state; `.error()`, `.isLoading()`,
 * `.reload()` and `.set()` work as before. Views check `.error()` to show what went wrong.
 */
export const rxResource: typeof ngRxResource = ((options: Parameters<typeof ngRxResource>[0]) =>
  safeValue(ngRxResource(options))) as typeof ngRxResource;

function safeValue<T>(ref: ResourceRef<T>): ResourceRef<T> {
  const original = ref.value;
  const read = computed(() => {
    if (ref.error()) return undefined as T;
    try {
      return original();
    } catch {
      return undefined as T;
    }
  });
  const value = (() => read()) as WritableSignal<T>;
  (value as unknown as Record<symbol, unknown>)[SIGNAL] = (read as unknown as Record<symbol, unknown>)[SIGNAL];
  value.set = (v: T) => original.set(v);
  value.update = (fn: (v: T) => T) => original.update(fn);
  value.asReadonly = () => read;
  Object.defineProperty(ref, 'value', { value, configurable: true });
  return ref;
}
