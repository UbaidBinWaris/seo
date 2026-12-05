/** Countries you can target. locationCode is the Google Ads geo id DataForSEO expects. */
export const MARKETS = [
  { country: "US", label: "United States", locationCode: 2840 },
  { country: "GB", label: "United Kingdom", locationCode: 2826 },
  { country: "CA", label: "Canada", locationCode: 2124 },
  { country: "AU", label: "Australia", locationCode: 2036 },
  { country: "IN", label: "India", locationCode: 2356 },
  { country: "PK", label: "Pakistan", locationCode: 2586 },
  { country: "AE", label: "United Arab Emirates", locationCode: 2784 },
  { country: "SA", label: "Saudi Arabia", locationCode: 2682 },
  { country: "DE", label: "Germany", locationCode: 2276 },
  { country: "FR", label: "France", locationCode: 2250 },
  { country: "ES", label: "Spain", locationCode: 2724 },
  { country: "NL", label: "Netherlands", locationCode: 2528 },
  { country: "SG", label: "Singapore", locationCode: 2702 },
] as const;

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "nl", label: "Dutch" },
  { code: "ar", label: "Arabic" },
  { code: "hi", label: "Hindi" },
  { code: "ur", label: "Urdu" },
] as const;

export type Market = { locationCode: number; languageCode: string; country: string };

export function marketFor(site: { country: string; languageCode: string }): Market {
  const match = MARKETS.find((m) => m.country === site.country);
  return {
    locationCode: match?.locationCode ?? 2840,
    languageCode: site.languageCode,
    country: match?.country ?? "US",
  };
}

export function marketLabel(country: string): string {
  return MARKETS.find((m) => m.country === country)?.label ?? country;
}
