const formatter = new Intl.DateTimeFormat('en-MY', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur',
});
export const dateTime = (value) => value && !Number.isNaN(Date.parse(value)) ? formatter.format(new Date(value)) : '—';
export const roleLabel = (role) => role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
export const malaysiaDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [values.year, values.month, values.day].join('-');
};
