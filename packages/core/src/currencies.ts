export type Currency = { code: string; symbol: string; decimals: number };

const c = (code: string, symbol: string, decimals = 2): Currency => ({ code, symbol, decimals });

export const CURRENCIES: readonly Currency[] = [
  c("USD", "$"), c("EUR", "€"), c("GBP", "£"), c("INR", "₹"), c("JPY", "¥", 0),
  c("CAD", "CA$"), c("AUD", "A$"), c("CHF", "CHF "), c("CNY", "CN¥"), c("SGD", "S$"),
  c("AED", "AED "), c("HKD", "HK$"), c("NZD", "NZ$"), c("SEK", "SEK "), c("NOK", "NOK "),
  c("DKK", "DKK "), c("MXN", "MX$"), c("BRL", "R$"), c("ZAR", "R "), c("KRW", "₩", 0),
  c("THB", "฿"), c("IDR", "Rp "), c("MYR", "RM "), c("PHP", "₱"), c("PLN", "zł "),
  c("TRY", "₺"), c("KWD", "KD ", 3), c("BHD", "BD ", 3), c("SAR", "SAR "), c("ILS", "₪"),
];

const byCode = new Map(CURRENCIES.map((x) => [x.code, x]));

export const isCurrency = (code: string): boolean => byCode.has(code);

export function getCurrency(code: string): Currency {
  const cur = byCode.get(code);
  if (!cur) throw new Error(`Unknown currency: ${code}`);
  return cur;
}
