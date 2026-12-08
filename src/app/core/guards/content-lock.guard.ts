import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { TestService } from '../services/test.service';

/**
 * Blocks learning pages while the learner has a required test they haven't passed.
 * (The database enforces the same rule, so this is just the friendly redirect.)
 */
export const contentLockGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const tests = inject(TestService);
  const router = inject(Router);
  await auth.ready;
  if (auth.isAdmin()) return true;
  const pending = await tests.refreshPending();
  return pending.length ? router.createUrlTree(['/tests', pending[0].id]) : true;
};
