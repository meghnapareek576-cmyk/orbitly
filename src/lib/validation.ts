export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export type PasswordCheck = { id: string; label: string; ok: boolean };

/** Password rules shown live under the password field. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { id: "length", label: "At least 8 characters", ok: password.length >= 8 },
    {
      id: "case",
      label: "Upper and lower case letters",
      ok: /[a-z]/.test(password) && /[A-Z]/.test(password),
    },
    { id: "number", label: "At least one number", ok: /\d/.test(password) },
  ];
}

export function isStrongPassword(password: string): boolean {
  return passwordChecks(password).every((c) => c.ok);
}
