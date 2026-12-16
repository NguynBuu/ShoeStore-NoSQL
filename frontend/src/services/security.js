/**
 * PROTOTYPE ONLY — not real security.
 * The Spring Boot backend will verify passwords with BCrypt. This deterministic FNV-1a digest only
 * lets the mock service layer compare demo passwords without storing plain text.
 */
export function mockHash(password) {
  let h = 0x811c9dc5;
  const s = `shoestore::${password}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `demo$fnv1a$${(h >>> 0).toString(16).padStart(8, '0')}`;
}
