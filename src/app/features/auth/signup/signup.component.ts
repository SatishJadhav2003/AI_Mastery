import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { passwordMatchValidator } from '../../../shared/validators/password-match.validator';

type Field = 'fullName' | 'email' | 'password' | 'confirmPassword';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './signup.component.html',
})
export class SignupComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly routes = APP_ROUTES;
  readonly loading = signal(false);
  readonly showPassword = signal(false);
  /** Set after sign-up when Supabase requires email confirmation. */
  readonly confirmationSentTo = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordMatchValidator() },
  );

  private readonly passwordValue = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });

  /** 0–4 strength score for the meter. */
  readonly strength = computed(() => {
    const p = this.passwordValue();
    let score = 0;
    if (p.length >= 8) score++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
    if (/\d/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p)) score++;
    return score;
  });
  readonly strengthLabel = computed(() => ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][this.strength()]);

  invalid(name: Field): boolean {
    const c = this.form.controls[name];
    const mismatch = name === 'confirmPassword' && this.form.hasError('passwordMismatch');
    return (c.invalid || mismatch) && (c.touched || c.dirty);
  }

  async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const { fullName, email, password } = this.form.getRawValue();
    const result = await this.auth.signUp(fullName.trim(), email.trim(), password);
    this.loading.set(false);

    if (!result.ok) {
      this.toast.error(result.error ?? 'Sign up failed.', { title: 'Could not create account' });
      return;
    }

    if (result.needsEmailConfirmation) {
      this.confirmationSentTo.set(email.trim());
      this.toast.info('Check your inbox to confirm your email.', { title: 'Almost there' });
      return;
    }

    this.toast.success(`Welcome aboard, ${fullName.trim().split(' ')[0]}!`, { title: 'Account created' });
    await this.router.navigateByUrl(APP_ROUTES.dashboard);
  }
}
