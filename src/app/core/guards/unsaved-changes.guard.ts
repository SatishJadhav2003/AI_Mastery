import { CanDeactivateFn } from '@angular/router';

export interface HasUnsavedChanges {
  canLeave(): boolean | Promise<boolean>;
}

/** Asks before leaving a page with unsaved edits. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => component.canLeave();
