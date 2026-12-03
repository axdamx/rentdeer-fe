import referenceData from "../data/listing-reference-data.json";
import {
  findLocalArea,
  findLocalRegion,
  localAreaNames,
  localAreas,
  matchesPropertyLocation,
} from "./local-areas";
import { type Property, roomTypes } from "./properties";

export const LISTINGS_PAGE_SIZE = 9;
export const MOBILE_LISTINGS_PAGE_SIZE = 4;
export const searchFacilities = referenceData.facilities;
export const roomTypeDatabaseValues: Record<string, string> = {
  "Master Bedroom": "master_bedroom",
  "Medium Bedroom": "medium_bedroom",
  "Single Bedroom": "single_bedroom",
  "Small Room": "small_room",
  "Soho/Studio": "soho_studio",
  "Whole Unit": "whole_unit",
};

export type PropertySearch = {
  query: string;
  city: string;
  type: string;
  minPrice: number;
  maxPrice: number;
  furnishedOnly: boolean;
  facility: string;
};

export const defaultPropertySearch: PropertySearch = {
  query: "",
  city: "All locations",
  type: "All",
  minPrice: 0,
  maxPrice: 0,
  furnishedOnly: false,
  facility: "",
};

const facilityAliases: Record<string, string[]> = {
  "Gym centre": ["gym", "gymnasium"],
  "Swimming pool": ["pool"],
  "24-hour security": ["security", "24 hour security"],
  "Laundry room": ["laundry", "laundry area"],
  "BBQ area": ["bbq", "barbecue"],
};

const roomAliases: [string, RegExp][] = [
  ["Master Bedroom", /\bmaster\s+(?:suite\s+)?(?:bedroom|room)\b/i],
  ["Medium Bedroom", /\bmedium\s+(?:bedroom|room)\b/i],
  ["Single Bedroom", /\bsingle\s+(?:bedroom|room)\b/i],
  ["Small Room", /\bsmall\s+(?:bedroom|room)\b/i],
  ["Soho/Studio", /\b(?:soho(?:\s*\/\s*studio)?|studio)\b/i],
  ["Whole Unit", /\bwhole\s+(?:unit|apartment)\b/i],
];

const escapePattern = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function matchesFacility(value: string, selected: string) {
  return [selected, ...(facilityAliases[selected] ?? [])].some(
    (name) => name.toLowerCase() === value.toLowerCase(),
  );
}

// Translate common phrases to existing filters; no AI, extra requests or SQL parser.
// Explicit dropdown choices take precedence over phrases in the keyword field.
export function interpretPropertySearch(input: PropertySearch): PropertySearch {
  const filters = { ...input };
  let text = input.query.trim().slice(0, 200);
  let interpreted = false;
  for (const [type, pattern] of roomAliases) {
    if (pattern.test(text)) {
      if (filters.type === "All") filters.type = type;
      text = text.replace(pattern, " ");
      interpreted = true;
      break;
    }
  }
  // Full facility names take precedence over short aliases (e.g. Outdoor gym).
  const facilities = searchFacilities
    .flatMap((facility) =>
      [facility, ...(facilityAliases[facility] ?? [])].map((phrase) => ({
        facility,
        phrase,
      })),
    )
    .sort((a, b) => b.phrase.length - a.phrase.length);
  for (const { facility, phrase } of facilities) {
    const pattern = new RegExp(`\\b${escapePattern(phrase)}\\b`, "i");
    if (pattern.test(text)) {
      if (!filters.facility) filters.facility = facility;
      text = text.replace(pattern, " ");
      interpreted = true;
      break;
    }
  }
  const amount = "(?:RM\\s*)?([\\d,]+)";
  const range = new RegExp(
    `\\b(?:between\\s+)?${amount}\\s*(?:-|to|and)\\s*${amount}\\b`,
    "i",
  );
  const ceiling = new RegExp(
    `\\b(under|below|less than|up to|at most|max(?:imum)?)\\s*${amount}\\b`,
    "i",
  );
  const floor = new RegExp(
    `\\b(over|above|more than|from|at least|min(?:imum)?)\\s*${amount}\\b`,
    "i",
  );
  const exact = /\bRM\s*([\d,]+)\b|^\s*(\d+)\s*$/i;
  const match =
    text.match(range) ??
    text.match(ceiling) ??
    text.match(floor) ??
    text.match(exact);
  if (match) {
    let min = 0;
    let max = 0;
    const number = (value: string) => Number(value.replaceAll(",", ""));
    if (range.test(match[0])) {
      min = number(match[1]);
      max = number(match[2]);
    } else if (ceiling.test(match[0])) {
      max =
        number(match[2]) -
        (/^(under|below|less than)$/i.test(match[1]) ? 1 : 0);
    } else if (floor.test(match[0])) {
      min =
        number(match[2]) + (/^(over|above|more than)$/i.test(match[1]) ? 1 : 0);
    } else {
      min = max = number(match[1] ?? match[2]);
    }
    if (
      Number.isSafeInteger(min) &&
      Number.isSafeInteger(max) &&
      min >= 0 &&
      max >= 0 &&
      (floor.test(match[0]) ? min > 0 : max > 0 && max >= min) &&
      Math.max(min, max) <= 1_000_000
    ) {
      if (!filters.minPrice && !filters.maxPrice) {
        filters.minPrice = min;
        filters.maxPrice = max;
      }
      text = text.replace(match[0], " ");
      interpreted = true;
    }
  }
  filters.query = interpreted
    ? text
        .replace(/\b(?:with|and|in|at|for|per month|monthly)\b/gi, " ")
        .replace(/[,;]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : text;
  return filters;
}

export function positiveInteger(
  value: unknown,
  fallback: number,
  max = 1_000_000,
) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0
    ? Math.min(number, max)
    : fallback;
}

export function readPropertySearch(params: Pick<URLSearchParams, "get">) {
  const location = params.get("city")?.trim() || defaultPropertySearch.city;
  const area = findLocalArea(params.get("area")) ?? findLocalArea(location);
  const budget = (params.get("budget") ?? "").split("-").map(Number);
  const validBudget =
    budget.length === 2 &&
    budget.every((value) => Number.isFinite(value) && value >= 0) &&
    (budget[1] === 0 || budget[1] >= budget[0]);
  const type = params.get("type");
  return interpretPropertySearch({
    query: (params.get("query") ?? "").trim().slice(0, 200),
    city: area?.name ?? findLocalRegion(location) ?? location,
    type: roomTypes.find((item) => item === type) ?? "All",
    minPrice: validBudget ? budget[0] : 0,
    maxPrice: validBudget ? budget[1] : 0,
    furnishedOnly: params.get("furnished") === "true",
    facility:
      searchFacilities.find((item) => item === params.get("facility")) ?? "",
  });
}

export function propertySearchParams(filters: PropertySearch, page = 1) {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set("query", filters.query.trim());
  if (filters.city !== "All locations") params.set("city", filters.city);
  if (filters.type !== "All") params.set("type", filters.type);
  if (filters.minPrice || filters.maxPrice)
    params.set("budget", `${filters.minPrice}-${filters.maxPrice}`);
  if (filters.furnishedOnly) params.set("furnished", "true");
  if (filters.facility) params.set("facility", filters.facility);
  if (page > 1) params.set("page", String(page));
  return params;
}

// Quote values as PostgREST literals, so commas/parentheses cannot alter a filter.
const literal = (value: string) =>
  `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

export function propertyLocationFilter(selected: string) {
  if (!selected || selected === "All locations") return null;
  const area = findLocalArea(selected);
  const region = findLocalRegion(selected);
  const selectedAreas = area
    ? [area]
    : localAreas.filter((item) => item.region === region);
  if (!selectedAreas.length) {
    return `city.ilike.${literal(selected)},area.ilike.${literal(selected)}`;
  }
  const names = selectedAreas.flatMap(localAreaNames);
  // A known area takes precedence over a legacy city name, matching the homepage catalog.
  const unknownArea = `or(area.is.null,and(${localAreas
    .flatMap(localAreaNames)
    .map((name) => `area.not.ilike.${literal(name)}`)
    .join(",")}))`;
  const fallbackCities = region ? [...names, region] : names;
  return [
    ...names.map((name) => `area.ilike.${literal(name)}`),
    `and(${unknownArea},or(${fallbackCities.map((name) => `city.ilike.${literal(name)}`).join(",")}))`,
  ].join(",");
}

export function safePropertyKeyword(value = "") {
  return value
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .trim()
    .slice(0, 200);
}

export function filterFallbackProperties(
  properties: Property[],
  filters: PropertySearch,
  admin = false,
) {
  const keyword = safePropertyKeyword(filters.query).toLowerCase();
  return properties.filter((property) => {
    if (!admin && property.status && property.status !== "published")
      return false;
    const units = property.units.filter(
      (unit) => admin || !unit.status || unit.status === "published",
    );
    const text =
      `${property.title} ${property.location} ${property.city} ${property.propertyType} ${units.map((unit) => `${unit.title} ${unit.roomType}`).join(" ")}`.toLowerCase();
    const requiresUnit =
      filters.type !== "All" ||
      filters.minPrice > 0 ||
      filters.maxPrice > 0 ||
      filters.furnishedOnly;
    return (
      text.includes(keyword) &&
      (!filters.facility ||
        property.facilities?.some((facility) =>
          matchesFacility(facility, filters.facility),
        )) &&
      matchesPropertyLocation(property, filters.city) &&
      (!requiresUnit ||
        units.some(
          (unit) =>
            (filters.type === "All" || unit.roomType === filters.type) &&
            unit.monthlyRent >= filters.minPrice &&
            (!filters.maxPrice || unit.monthlyRent <= filters.maxPrice) &&
            (!filters.furnishedOnly || unit.furnished),
        ))
    );
  });
}

// Keep the control compact even with thousands of listings (including on phones).
export function paginationItems(
  page: number,
  totalPages: number,
): (number | "start-gap" | "end-gap")[] {
  if (totalPages <= 5)
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (page <= 3) return [1, 2, 3, "end-gap", totalPages];
  if (page >= totalPages - 2)
    return [1, "start-gap", totalPages - 2, totalPages - 1, totalPages];
  return [1, "start-gap", page, "end-gap", totalPages];
}
