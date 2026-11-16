import referenceData from "@/data/listing-reference-data.json";

export type TransitStation = (typeof transitStations)[number];

export const facilityOptions = referenceData.facilities;
export const transitMap = referenceData.transitMap;
export const transitStations = referenceData.transitStations.map((station) => ({
  ...station,
  transportType:
    /\b(MRT|LRT|KTM|BRT|ERL|Monorail)\b/i.exec(station.station)?.[0] ?? "Rail",
}));

export const transitStationById = new Map(
  transitStations.map((station) => [station.id, station]),
);
