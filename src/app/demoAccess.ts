/** Demo is an opt-in sandbox, never a fallback for a failed live login. */
export function isDemoEnabled(flag: string | undefined): boolean {
  return flag === 'true';
}

export function acceptsDemoCredentials(enabled: boolean, email: string, password: string): boolean {
  return enabled && email.trim().toLowerCase() === 'admin@smartschool.demo' && password === 'SmartSchool@2026';
}
