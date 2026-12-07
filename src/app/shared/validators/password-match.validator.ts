import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Group validator: sets `passwordMismatch` when the two controls differ. */
export function passwordMatchValidator(passwordKey = 'password', confirmKey = 'confirmPassword'): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const password = group.get(passwordKey)?.value;
    const confirm = group.get(confirmKey)?.value;
    return password && confirm && password !== confirm ? { passwordMismatch: true } : null;
  };
}
