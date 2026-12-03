import { getPopulatedCities } from "@/lib/db";
import { getCity, cityName } from "@/lib/cities";

// "Tokyo and Osaka" / "Tokyo, Osaka and Kyoto" (EN), "東京・大阪" (JA) — the
// cities that actually have cafes, in registry order (Tokyo first). Used by the
// homepage copy so launching a city updates it with no code change.
export function cityList(locale: "en" | "ja"): string {
  const names = getPopulatedCities().map((s) => cityName(getCity(s)!, locale));
  if (locale === "ja") return names.join("・");
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
