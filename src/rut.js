/**
 * Utilidades de validación y formateo para RUT chileno (Módulo 11).
 */

export function cleanRut(raw = '') {
  return String(raw).replace(/[^0-9kK]/g, '').toUpperCase();
}

export function computeRutDv(bodyStr) {
  let sum = 0;
  let multiplier = 2;
  for (let i = bodyStr.length - 1; i >= 0; i--) {
    sum += Number(bodyStr[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const remainder = 11 - (sum % 11);
  if (remainder === 11) return '0';
  if (remainder === 10) return 'K';
  return String(remainder);
}

export function validateRut(raw) {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 7 || cleaned.length > 9) {
    return { valid: false, error: 'El RUT debe tener entre 7 y 9 caracteres.' };
  }
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  if (!/^\d+$/.test(body) || Number(body) < 1000000) {
    return { valid: false, error: 'El número de RUT ingresado no es válido.' };
  }
  const expectedDv = computeRutDv(body);
  if (dv !== expectedDv) {
    return {
      valid: false,
      error: 'El dígito verificador del RUT no coincide. Revísalo e intenta nuevamente.'
    };
  }
  const normalized = `${Number(body)}-${dv}`;
  const formatted = `${Number(body).toLocaleString('es-CL').replace(/,/g, '.')}-${dv}`;
  return { valid: true, normalized, formatted };
}

export function formatRutDisplay(raw) {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 2) return cleaned;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formattedBody}-${dv}`;
}
