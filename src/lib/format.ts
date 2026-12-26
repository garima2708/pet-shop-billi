// Prices are whole US cents everywhere (as in the database); show them as "$24.99".
const formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const dollars = (cents: number) => formatter.format(cents / 100);
