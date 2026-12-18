// Dollars for people. AI costs are small (a conversation is a few cents), so amounts under a dollar show
// four decimals and larger ones show cents.
export function formatUsd(usd: number): string {
   return `$${usd < 1 ? usd.toFixed(4) : usd.toFixed(2)}`;
}
