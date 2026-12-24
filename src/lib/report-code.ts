const REPORT_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REPORT_CODE_LENGTH = 8;
const REPORT_CODE_PATTERN = /^[2-9A-HJ-NP-Z]{8}$/;
const LEGACY_REPORT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function generateReportCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(REPORT_CODE_LENGTH));
  let code = "";
  for (const byte of bytes) {
    code += REPORT_CODE_ALPHABET[byte % REPORT_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeReportCode(value: string): string | null {
  const trimmed = value.trim();
  const upper = trimmed.toUpperCase();
  if (REPORT_CODE_PATTERN.test(upper)) return upper;
  if (LEGACY_REPORT_ID_PATTERN.test(trimmed)) return trimmed.toLowerCase();
  return null;
}
