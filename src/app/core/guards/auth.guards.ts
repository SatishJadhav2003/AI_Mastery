import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { APP_ROUTES } from '../constants/routes.const';
import { AuthService } from '../services/auth.service';

/** Only signed-in users. Others go to /login (with returnUrl). */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.isLoggedIn()
    ? true
    : router.createUrlTree([APP_ROUTES.login], { queryParams: { returnUrl: state.url } });
};

/** Only signed-out users (login/signup pages). Signed-in users go to the dashboard. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.isLoggedIn() ? router.createUrlTree([APP_ROUTES.dashboard]) : true;
};

/** Only admins (profiles.is_admin = true). */
export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  if (!auth.isLoggedIn()) return router.createUrlTree([APP_ROUTES.login]);
  return auth.isAdmin() ? true : router.createUrlTree([APP_ROUTES.dashboard]);
};
