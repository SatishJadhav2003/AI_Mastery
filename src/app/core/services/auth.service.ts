import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthError, Session } from '@supabase/supabase-js';
import { APP_ROUTES } from '../constants/routes.const';
import { Profile } from '../models';
import { SupabaseService } from './supabase.service';

export interface AuthResult {
  ok: boolean;
  error?: string;
  /** True when sign-up succeeded but Supabase requires email confirmation first. */
  needsEmailConfirmation?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private supabase = inject(SupabaseService).client;
  private router = inject(Router);

  readonly session = signal<Session | null>(null);
  readonly profile = signal<Profile | null>(null);

  readonly user = computed(() => this.session()?.user ?? null);
  /** Changes only when a different user signs in/out (not on token refresh or tab focus). */
  readonly userId = computed(() => this.session()?.user.id ?? null);
  readonly isLoggedIn = computed(() => !!this.session());
  readonly isAdmin = computed(() => !!this.profile()?.is_admin);

  /** Resolves once the stored session (and profile) has been loaded. Guards await this. */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    try {
      const { data } = await this.supabase.auth.getSession();
      this.session.set(data.session);
      if (data.session) await this.loadProfile(data.session.user.id);
    } catch (err) {
      console.error('[Auth] Failed to restore session', err);
    }

    this.supabase.auth.onAuthStateChange((event, session) => {
      this.session.set(session);
      if (!session) {
        this.profile.set(null);
      } else if (event === 'USER_UPDATED' || (event === 'SIGNED_IN' && this.profile()?.id !== session.user.id)) {
        // Supabase also emits SIGNED_IN when the tab regains focus — only reload for a new user.
        // Don't await Supabase calls inside this callback (can deadlock the auth lock).
        setTimeout(() => this.loadProfile(session.user.id));
      }
    });
  }

  async loadProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('[Auth] Failed to load profile', error);
      return null;
    }
    this.profile.set(data as Profile | null);
    return data as Profile | null;
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: this.friendlyError(error) };

    this.session.set(data.session);
    await this.loadProfile(data.user.id);
    return { ok: true };
  }

  async signUp(fullName: string, email: string, password: string): Promise<AuthResult> {
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}${APP_ROUTES.login}`,
      },
    });
    if (error) return { ok: false, error: this.friendlyError(error) };

    // Supabase returns a user with no identities when the email is already registered
    // (and confirmations are on) to avoid leaking which emails exist.
    if (data.user && data.user.identities?.length === 0) {
      return { ok: false, error: 'An account with this email already exists. Try logging in.' };
    }

    if (!data.session) return { ok: true, needsEmailConfirmation: true };

    this.session.set(data.session);
    await this.loadProfile(data.session.user.id);
    return { ok: true };
  }

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
    this.session.set(null);
    this.profile.set(null);
    await this.router.navigateByUrl(APP_ROUTES.login);
  }

  private friendlyError(error: AuthError): string {
    const msg = error.message.toLowerCase();
    if (msg.includes('invalid login credentials')) return 'Incorrect email or password.';
    if (msg.includes('email not confirmed')) return 'Please confirm your email first — check your inbox.';
    if (msg.includes('already registered')) return 'An account with this email already exists. Try logging in.';
    if (msg.includes('password should be')) return error.message;
    // Supabase's built-in email sender allows only a few emails per hour for the whole project.
    if (msg.includes('email rate limit')) {
      return 'Too many sign-up emails were sent in the last hour. Please try again in about an hour, or ask your mentor.';
    }
    if (msg.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
    if (msg.includes('failed to fetch')) return 'Could not reach the server. Check your connection or Supabase settings.';
    return error.message;
  }
}
