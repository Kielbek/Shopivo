import { CanDeactivateFn } from '@angular/router';

/**
 * Pages with a form cannot be left (links, the back button, switching stores…) while they have unsaved changes: the
 * unsaved-changes bar (shared-ui) shakes instead, until the merchant saves or discards. Kept free of the UI library so
 * the routes stay light.
 */
export const unsavedChangesGuard: CanDeactivateFn<{ hasUnsavedChanges?: () => boolean }> = (page, _route, _state, next) => {
  if (page?.hasUnsavedChanges?.()) {
    // `url`: where the merchant wanted to go (a page may offer "leave without saving")
    window.dispatchEvent(new CustomEvent('sv-unsaved-attempt', { detail: { url: next?.url ?? null } }));
    return false;
  }
  return true;
};
