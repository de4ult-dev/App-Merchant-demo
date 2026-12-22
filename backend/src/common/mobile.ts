import { badRequest } from './api-error';

export function normalizeMobile(raw: string): string {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) {
    throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
      { field: 'mobile', message: 'mobile is not a valid number' },
    ]);
  }
  let normalized: string;
  if (digits.startsWith('00')) normalized = `+${digits.slice(2)}`;
  else if (digits.startsWith('20') && digits.length >= 11) normalized = `+${digits}`;
  else if (digits.startsWith('0') && digits.length === 11) normalized = `+20${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('1')) normalized = `+20${digits}`;
  else normalized = `+${digits}`;

  const length = normalized.replace(/\D/g, '').length;
  if (length < 8 || length > 15) {
    throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
      { field: 'mobile', message: 'mobile must be a phone number with 8 to 15 digits' },
    ]);
  }
  return normalized;
}
