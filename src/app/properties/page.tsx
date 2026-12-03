"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, Suspense, useEffect, useRef, useState } from "react";
import Link from "@/components/navigation-link";
import PropertyGallery from "@/components/property-gallery";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import TransitPropertyExplorer from "@/components/transit-property-explorer";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { apiRequest } from "@/lib/api-client";
import {
  cities,
  type Property,
  roomTypeLabel,
  roomTypes,
} from "@/lib/properties";
import {
  defaultPropertySearch,
  interpretPropertySearch,
  LISTINGS_PAGE_SIZE,
  type PropertySearch,
  paginationItems,
  positiveInteger,
  propertySearchParams,
  readPropertySearch,
  searchFacilities,
} from "@/lib/property-search";
import { queryKeys } from "@/lib/query-keys";
import { useListingPageSize } from "@/lib/use-listing-page-size";
import { useRouter } from "@/lib/use-navigation-router";

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      <circle cx="10.8" cy="10.8" r="5.8" />
      <path d="m15.2 15.2 4.3 4.3" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}

const prices = [
  ["Any budget", 0, 0],
  ["RM400 - RM699", 400, 699],
  ["RM700 - RM899", 700, 899],
  ["RM900 - RM1499", 900, 1499],
  ["RM1500 - RM1999", 1500, 1999],
  ["RM2000 - RM3000", 2000, 3000],
] as const;

export default function PropertiesPage() {
  return (
    <Suspense
      fallback={
        <main className="listing-page">
          <SiteHeader active="properties" tone="dark" />
          <div className="empty-results">Loading available properties...</div>
        </main>
      }
    >
      <PropertiesBrowser />
    </Suspense>
  );
}

function PropertiesBrowser() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const applied = readPropertySearch(searchParams);
  const requestedPage = positiveInteger(searchParams.get("page"), 1);
  const pageSize = useListingPageSize(LISTINGS_PAGE_SIZE);
  const [filters, setFilters] = useState(applied);
  const [previousSearchKey, setPreviousSearchKey] = useState(searchKey);
  // Keep the form in sync with links and browser back/forward navigation.
  if (previousSearchKey !== searchKey) {
    setPreviousSearchKey(searchKey);
    setFilters(applied);
  }
  const { query, city, type, minPrice, maxPrice, furnishedOnly, facility } =
    filters;
  const resultsRef = useRef<HTMLElement>(null);
  const params = propertySearchParams(applied, requestedPage);
  params.set("pageSize", String(pageSize ?? LISTINGS_PAGE_SIZE));
  const propertiesQuery = useQuery({
    enabled: pageSize !== null,
    queryKey: queryKeys.properties.list({ search: params.toString() }),
    queryFn: ({ signal }) =>
      apiRequest<{
        data: Property[];
        total: number;
        page: number;
        pageSize: number;
      }>(`/api/properties?${params}`, { signal }),
  });
  const properties = propertiesQuery.data?.data ?? [];
  const total = propertiesQuery.data?.total ?? 0;
  const page = propertiesQuery.data?.page ?? requestedPage;
  const resultPageSize =
    propertiesQuery.data?.pageSize ?? pageSize ?? LISTINGS_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / resultPageSize));
  const searched = Boolean(propertySearchParams(applied).toString());
  const updateFilters = (patch: Partial<PropertySearch>) =>
    setFilters((current) => ({ ...current, ...patch }));
  const pageHref = (target: number) => {
    const queryString = propertySearchParams(applied, target).toString();
    return `/properties${queryString ? `?${queryString}` : ""}`;
  };
  const scrollToResults = () =>
    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
  const applyFilters = (next = filters) => {
    const interpreted = interpretPropertySearch(next);
    setFilters(interpreted);
    const queryString = propertySearchParams(interpreted).toString();
    router.push(`/properties${queryString ? `?${queryString}` : ""}`, {
      scroll: false,
    });
    scrollToResults();
  };
  const navigatePage = (
    event: MouseEvent<HTMLAnchorElement>,
    target: number,
  ) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    router.push(pageHref(target), { scroll: false });
    scrollToResults();
  };
  const normalizedHref = pageHref(page);
  useEffect(() => {
    if (propertiesQuery.data && page !== requestedPage)
      router.replace(normalizedHref, { scroll: false });
  }, [propertiesQuery.data, page, requestedPage, router, normalizedHref]);
  const activeFilters = [
    ...(applied.query
      ? [{ label: `Keyword: ${applied.query}`, patch: { query: "" } }]
      : []),
    ...(applied.city !== "All locations"
      ? [{ label: applied.city, patch: { city: "All locations" } }]
      : []),
    ...(applied.type !== "All"
      ? [{ label: roomTypeLabel(applied.type), patch: { type: "All" } }]
      : []),
    ...(applied.minPrice || applied.maxPrice
      ? [
          {
            label:
              applied.minPrice && applied.maxPrice
                ? `RM${applied.minPrice.toLocaleString()}–RM${applied.maxPrice.toLocaleString()}`
                : applied.maxPrice
                  ? `Up to RM${applied.maxPrice.toLocaleString()}`
                  : `From RM${applied.minPrice.toLocaleString()}`,
            patch: { minPrice: 0, maxPrice: 0 },
          },
        ]
      : []),
    ...(applied.facility
      ? [{ label: applied.facility, patch: { facility: "" } }]
      : []),
    ...(applied.furnishedOnly
      ? [{ label: "Fully furnished", patch: { furnishedOnly: false } }]
      : []),
  ];

  return (
    <main className="listing-page">
      <section className="listing-hero">
        <SiteHeader active="properties" tone="dark" />
        <div className="rd-page-hero-inner listing-hero-inner">
          <div className="listing-hero-copy">
            <span className="rd-script-label">Find your new stay</span>
            <h1>
              Find a room that feels like <span>home.</span>
            </h1>
            <p>
              Browse clean, affordable, ready-to-move-in rooms and units across
              Klang Valley, with the details you need before you enquire.
            </p>
          </div>
          <search className="search-panel" aria-label="Search properties">
            <fieldset className="search-tabs" aria-label="Listing filters">
              <button
                type="button"
                className={!furnishedOnly ? "is-selected" : ""}
                aria-pressed={!furnishedOnly}
                onClick={() =>
                  applyFilters({ ...filters, furnishedOnly: false })
                }
              >
                All stays
              </button>
              <button
                type="button"
                className={furnishedOnly ? "is-selected" : ""}
                aria-pressed={furnishedOnly}
                onClick={() =>
                  applyFilters({ ...filters, furnishedOnly: true })
                }
              >
                Fully furnished
              </button>
            </fieldset>
            <form
              className="search-row"
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters();
              }}
            >
              <label>
                <span>What are you looking for?</span>
                <div className="input-with-icon">
                  <SearchIcon />
                  <input
                    value={query}
                    onChange={(event) =>
                      updateFilters({ query: event.target.value })
                    }
                    maxLength={200}
                    aria-describedby="property-search-help"
                    placeholder="Master room under RM900"
                  />
                </div>
              </label>
              <label>
                <span>Location</span>
                <select
                  value={city}
                  onChange={(event) =>
                    updateFilters({ city: event.target.value })
                  }
                >
                  <option>All locations</option>
                  {cities.map((location) => (
                    <option key={location}>{location}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Room type</span>
                <select
                  value={type}
                  onChange={(event) =>
                    updateFilters({ type: event.target.value })
                  }
                >
                  <option>All</option>
                  {roomTypes.map((roomType) => (
                    <option key={roomType} value={roomType}>
                      {roomTypeLabel(roomType)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Monthly budget</span>
                <select
                  value={`${minPrice}-${maxPrice}`}
                  onChange={(event) => {
                    const [minimum, maximum] = event.target.value
                      .split("-")
                      .map(Number);
                    updateFilters({ minPrice: minimum, maxPrice: maximum });
                  }}
                >
                  {prices.map(([label, minimum, maximum]) => (
                    <option value={`${minimum}-${maximum}`} key={label}>
                      {label}
                    </option>
                  ))}
                  {!prices.some(
                    ([, min, max]) => min === minPrice && max === maxPrice,
                  ) && (
                    <option value={`${minPrice}-${maxPrice}`}>
                      {minPrice && maxPrice
                        ? `RM${minPrice} – RM${maxPrice}`
                        : maxPrice
                          ? `Up to RM${maxPrice}`
                          : `From RM${minPrice}`}
                    </option>
                  )}
                </select>
              </label>
              <label>
                <span>Facility</span>
                <select
                  value={facility}
                  onChange={(event) =>
                    updateFilters({ facility: event.target.value })
                  }
                >
                  <option value="">Any facility</option>
                  {searchFacilities.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="rd-yellow-button search-submit">
                Search <SearchIcon />
              </button>
            </form>
            <p className="search-help" id="property-search-help">
              Search by name or area, or try “master room under RM900 with gym”.
              You can also combine the filters above.
            </p>
            <fieldset
              className="search-shortcuts"
              aria-label="Quick search filters"
            >
              <span>Quick filters</span>
              {[
                {
                  label: "Under RM900",
                  selected: minPrice === 0 && maxPrice === 899,
                  patch: { minPrice: 0, maxPrice: maxPrice === 899 ? 0 : 899 },
                },
                {
                  label: "Gym",
                  selected: facility === "Gym centre",
                  patch: {
                    facility: facility === "Gym centre" ? "" : "Gym centre",
                  },
                },
                {
                  label: "Swimming pool",
                  selected: facility === "Swimming pool",
                  patch: {
                    facility:
                      facility === "Swimming pool" ? "" : "Swimming pool",
                  },
                },
              ].map((shortcut) => (
                <button
                  key={shortcut.label}
                  type="button"
                  aria-pressed={shortcut.selected}
                  onClick={() =>
                    applyFilters({ ...filters, ...shortcut.patch })
                  }
                >
                  {shortcut.label}
                </button>
              ))}
            </fieldset>
            {activeFilters.length > 0 && (
              <fieldset
                className="search-active-filters"
                aria-label="Applied search filters"
              >
                {activeFilters.map(({ label, patch }) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={`Remove ${label} filter`}
                    onClick={() => applyFilters({ ...applied, ...patch })}
                  >
                    {label} <span aria-hidden="true">×</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => applyFilters(defaultPropertySearch)}
                >
                  Clear all
                </button>
              </fieldset>
            )}
            {searched && (
              <p className="search-feedback" aria-live="polite">
                {propertiesQuery.isPending
                  ? "Searching available properties..."
                  : propertiesQuery.isError
                    ? "Unable to load matching properties."
                    : `${total} rental ${total === 1 ? "property matches" : "properties match"} your search.`}
              </p>
            )}
          </search>
        </div>
      </section>

      <section className="listing-results content-section" ref={resultsRef}>
        <div className="section-heading">
          <div>
            <span className="rd-script-label">Explore listings</span>
            <h2>
              {propertiesQuery.isPending
                ? "Finding your next stay..."
                : `${total} properties to explore`}
            </h2>
          </div>
          <p>
            Explore each residence first, then choose the room or unit that fits
            your budget and lifestyle.
          </p>
        </div>
        <div className="listing-toolbar">
          <div className="listing-filters">
            {["All", ...roomTypes].map((filter) => (
              <button
                type="button"
                className={applied.type === filter ? "is-selected" : ""}
                aria-pressed={applied.type === filter}
                onClick={() => applyFilters({ ...applied, type: filter })}
                key={filter}
              >
                {filter}
              </button>
            ))}
          </div>
          <span>
            Sorted by: <strong>Featured</strong>
          </span>
        </div>
        {propertiesQuery.isPending ? (
          <div className="empty-results">
            <h3>Loading available properties...</h3>
          </div>
        ) : propertiesQuery.isError ? (
          <div className="empty-results">
            <h3>We could not load the properties.</h3>
            <p>Please refresh the page or try again shortly.</p>
          </div>
        ) : properties.length > 0 ? (
          <>
            <div className="property-grid listing-grid">
              {properties.map((property) => (
                <article className="property-card" key={property.slug}>
                  <PropertyGallery
                    className="property-image"
                    images={property.gallery}
                    alt={property.title}
                    label={`${property.units.length} rental options`}
                  />
                  <div className="property-content">
                    <span className="property-location">
                      {property.location}
                    </span>
                    <h3>{property.title}</h3>
                    <p>{property.description}</p>
                    <div className="property-details">
                      <span>{property.propertyType}</span>
                      <span>{property.facilities.length} facilities</span>
                      <strong>
                        From RM
                        {property.units.length
                          ? Math.min(
                              ...property.units.map((unit) => unit.monthlyRent),
                            ).toLocaleString()
                          : "—"}{" "}
                        / month
                      </strong>
                    </div>
                    <Link
                      className="property-button"
                      href={`/properties/${property.slug}`}
                    >
                      Explore Property <ArrowIcon />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
            <div className="listing-pagination">
              <p className="listing-page-count" aria-live="polite">
                Showing {(page - 1) * resultPageSize + 1}–
                {Math.min(page * resultPageSize, total)} of {total} properties
              </p>
              {totalPages > 1 && (
                <Pagination aria-label="Listing pages">
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        href={page > 1 ? pageHref(page - 1) : undefined}
                        aria-disabled={page === 1}
                        tabIndex={page === 1 ? -1 : undefined}
                        onClick={(event) => {
                          if (page > 1) navigatePage(event, page - 1);
                          else event.preventDefault();
                        }}
                      />
                    </PaginationItem>
                    {paginationItems(page, totalPages).map((item) => (
                      <PaginationItem key={item}>
                        {typeof item === "number" ? (
                          <PaginationLink
                            href={pageHref(item)}
                            isActive={page === item}
                            aria-label={`Page ${item}`}
                            onClick={(event) => navigatePage(event, item)}
                          >
                            {item}
                          </PaginationLink>
                        ) : (
                          <PaginationEllipsis />
                        )}
                      </PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext
                        href={
                          page < totalPages ? pageHref(page + 1) : undefined
                        }
                        aria-disabled={page === totalPages}
                        tabIndex={page === totalPages ? -1 : undefined}
                        onClick={(event) => {
                          if (page < totalPages) navigatePage(event, page + 1);
                          else event.preventDefault();
                        }}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          </>
        ) : (
          <div className="empty-results">
            <h3>No properties match those filters.</h3>
            <p>Try a different city, room type, or monthly budget.</p>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => applyFilters(defaultPropertySearch)}
            >
              Clear Filters
            </button>
          </div>
        )}
      </section>

      <TransitPropertyExplorer properties={properties} currentPageOnly />

      <section className="rd-page-cta-section">
        <div className="about-cta listing-cta">
          <div>
            <span className="rd-script-label">Need a little help?</span>
            <h2>Let&apos;s find your next stay together.</h2>
            <p>
              Share what you are looking for and a RentDeer advisor will curate
              a shortlist for you.
            </p>
          </div>
          <Link className="rd-yellow-button" href="/contact">
            Talk to RentDeer <ArrowIcon />
          </Link>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
