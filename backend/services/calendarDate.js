module.exports = function validDate(date) {
  if (typeof date !== 'string' || !/^(19|20|21)\d\d-\d\d-\d\d$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};
