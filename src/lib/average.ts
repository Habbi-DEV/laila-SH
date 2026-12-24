export const average = (list: { rating: number }[]) => Math.round(list.reduce((s, r) => s + r.rating, 0) / list.length * 10) / 10;
