export const API = (process.env.REACT_APP_API_URL || '').trim().replace(/\/+$/, '');

export async function schoolRequest(path, { body, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${localStorage.getItem('authToken')}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || data.error || 'School request failed');
  return data;
}

export function renewPasswordSession(previousToken, result) {
  if (!previousToken || localStorage.getItem('authToken') !== previousToken) {
    throw new Error('Password changed, but your session changed during the request. Sign in again.');
  }
  if (typeof result.token !== 'string' || !result.token) {
    throw new Error('Password changed, but session renewal failed. Sign in again.');
  }
  localStorage.setItem('authToken', result.token);
}

export const localDate = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const schoolCurrencies = Intl.supportedValuesOf('currency');
export const currencyDigits = currency =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
export const formatMinorMoney = (minor, currency) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 10 ** currencyDigits(currency));

export function parseMinorMoney(value, currency) {
  const digits = currencyDigits(currency);
  const pattern = digits ? new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`) : /^\d+$/;
  if (typeof value !== 'string' || !pattern.test(value.trim())) {
    throw new Error(`Enter a non-negative ${currency} amount with at most ${digits} decimal places, without currency symbols or exponents`);
  }
  const [whole, fraction = ''] = value.trim().split('.');
  const amount = Number(whole + fraction.padEnd(digits, '0'));
  if (!Number.isSafeInteger(amount) || amount > 100000000) throw new Error('Amount cannot exceed 100000000 currency minor units');
  return amount;
}
