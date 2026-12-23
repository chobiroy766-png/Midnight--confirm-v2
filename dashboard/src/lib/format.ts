export const fmtDate = (d: Date | string) => {
  const x = new Date(d);
  return `${x.toISOString().slice(0, 10)} ${x.toISOString().slice(11, 16)} UTC`;
};
export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
export const pageSize = 20;
export const toInt = (v: string | undefined, d = 1) => {
  const n = parseInt(v ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : d;
};
