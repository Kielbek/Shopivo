import { CanDeactivateFn } from '@angular/router';

/**
 * Pages with a form cannot be left (links, the back button, switching stores…) while they have unsaved changes: the
 * unsaved-changes bar (shared-ui) shakes instead, until the merchant saves or discards. Kept free of the UI library so
 * the routes stay light.
 */
export const unsavedChangesGuard: CanDeactivateFn<{ hasUnsavedChanges?: () => boolean }> = (page) => {
  if (page?.hasUnsavedChanges?.()) {
    window.dispatchEvent(new CustomEvent('sv-unsaved-attempt'));
    return false;
  }
  return true;
};
