/**
 * Validación y formateo instantáneo de RUT chileno (Módulo 11) en el navegador.
 */

export function cleanRut(raw = '') {
  return String(raw).replace(/[^0-9kK]/g, '').toUpperCase().slice(0, 9);
}

export function formatRutInput(raw = '') {
  const cleaned = cleanRut(raw);
  if (cleaned.length <= 1) return cleaned;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formattedBody}-${dv}`;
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

export function validateRut(raw = '') {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 7 || cleaned.length > 9) {
    return { valid: false, message: 'Ingresa un RUT completo (ej: 12.345.678-9).' };
  }
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  if (!/^\d+$/.test(body) || Number(body) < 1000000) {
    return { valid: false, message: 'Número de RUT inválido.' };
  }
  const expected = computeRutDv(body);
  if (dv !== expected) {
    return { valid: false, message: 'Dígito verificador incorrecto.' };
  }
  return {
    valid: true,
    formatted: formatRutInput(cleaned),
    message: 'RUT válido ✓'
  };
}

export function attachLiveRutFormatter(inputEl, statusEl) {
  if (!inputEl) return;
  inputEl.addEventListener('input', () => {
    const formatted = formatRutInput(inputEl.value);
    inputEl.value = formatted;

    if (!statusEl) return;
    if (!formatted) {
      statusEl.textContent = '';
      statusEl.className = 'rut-status';
      return;
    }
    const check = validateRut(formatted);
    statusEl.textContent = check.message;
    statusEl.className = `rut-status ${check.valid ? 'valid' : 'invalid'}`;
  });
}
