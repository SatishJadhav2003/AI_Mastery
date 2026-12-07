import { Injectable } from '@angular/core';
import { createClient, processLock, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

/**
 * Single shared Supabase client for the whole app.
 * Feature services inject this and use `.client` — never call createClient elsewhere.
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient;
  readonly isConfigured: boolean;

  constructor() {
    const { url, anonKey } = environment.supabase;
    this.isConfigured = !url.startsWith('YOUR_') && !anonKey.startsWith('YOUR_');
    if (!this.isConfigured) {
      console.error(
        '[Supabase] Missing credentials. Add your project URL and anon key in src/environments/environment*.ts',
      );
    }

    // createClient throws on an invalid URL, so fall back to a placeholder until creds are added.
    this.client = createClient(this.isConfigured ? url : 'https://placeholder.supabase.co', this.isConfigured ? anonKey : 'placeholder', {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // The default navigator.locks implementation conflicts with zone.js in Angular.
        lock: processLock,
      },
    });
  }
}
