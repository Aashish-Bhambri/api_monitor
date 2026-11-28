/** Mirrors the server's rules (server/src/lib/validation.ts) for instant feedback. */
export function passwordProblem(v: string): string | null {
  if (v.length < 8) return 'Use at least 8 characters.'
  if (new TextEncoder().encode(v).length > 72) return 'Use at most 72 bytes.'
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Include at least one letter and one number.'
  if (/^(.)\1+$/.test(v)) return 'That password is too simple.'
  return null
}
