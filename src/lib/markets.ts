/** Countries you can target (ISO 3166-1 alpha-2). Google and Bing both take these codes. */
export const MARKETS = [
  { country: "US", label: "United States" },
  { country: "GB", label: "United Kingdom" },
  { country: "CA", label: "Canada" },
  { country: "AU", label: "Australia" },
  { country: "IN", label: "India" },
  { country: "PK", label: "Pakistan" },
  { country: "AE", label: "United Arab Emirates" },
  { country: "SA", label: "Saudi Arabia" },
  { country: "DE", label: "Germany" },
  { country: "FR", label: "France" },
  { country: "ES", label: "Spain" },
  { country: "NL", label: "Netherlands" },
  { country: "SG", label: "Singapore" },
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

export type Market = { country: string; languageCode: string };

export function marketFor(site: { country: string; languageCode: string }): Market {
  const known = MARKETS.some((m) => m.country === site.country);
  return { country: known ? site.country : "US", languageCode: site.languageCode };
}

export function marketLabel(country: string): string {
  return MARKETS.find((m) => m.country === country)?.label ?? country;
}
