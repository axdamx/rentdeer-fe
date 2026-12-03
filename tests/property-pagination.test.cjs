const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function load(relative, overrides = {}) {
  const filename = path.resolve(__dirname, relative);
  if (filename.endsWith(".json")) return require(filename);
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  compiled.require = (name) =>
    Object.hasOwn(overrides, name)
      ? overrides[name]
      : name.startsWith(".")
        ? load(
            path.relative(
              __dirname,
              path.resolve(
                path.dirname(filename),
                name.endsWith(".json") ? name : `${name}.ts`,
              ),
            ),
            overrides,
          )
        : require(name);
  compiled._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
  return compiled.exports;
}
const search = load("../src/lib/property-search.ts");
const rental = load("../src/lib/rental-options.ts");
const fixture = Array.from({ length: 1000 }, (_, index) => ({
  id: String(index),
  slug: `property-${index}`,
  title: `Residence ${index}`,
  location: "Sentul, Kuala Lumpur",
  city: "Kuala Lumpur",
  area: index % 2 ? "Sentul" : "Cheras",
  propertyType: "Condominium",
  status: "published",
  facilities:
    index % 2 ? ["Gym centre", "24-hour security"] : ["Swimming pool"],
  units: [
    {
      title: "Master room",
      roomType: "Master Bedroom",
      monthlyRent: 800,
      furnished: true,
      status: "published",
    },
  ],
}));
const { listProperties } = load("../src/lib/property-repository.ts", {
  "server-only": {},
  "@/lib/env": { hasSupabaseEnv: () => false },
  "@/lib/listing-schema": {},
  "@/lib/supabase/server": {},
  "@/lib/properties": { properties: fixture },
  "@/lib/property-search": search,
  "@/lib/rental-options": rental,
});

test("1000 listings are split into 112 pages with nine unique properties per full page", async () => {
  const slugs = [];
  for (let page = 1; page <= 112; page++) {
    const result = await listProperties({
      page,
      pageSize: search.LISTINGS_PAGE_SIZE,
    });
    assert.equal(result.total, 1000);
    assert.equal(result.data.length, page === 112 ? 1 : 9);
    slugs.push(...result.data.map((property) => property.slug));
  }
  assert.equal(new Set(slugs).size, 1000);
});

test("location filters apply before the page limit, and out-of-range pages recover", async () => {
  const result = await listProperties({
    city: "Sentul",
    pageSize: search.LISTINGS_PAGE_SIZE,
    page: 2,
  });
  assert.equal(result.total, 500);
  assert.equal(result.data.length, 9);
  assert.ok(result.data.every((property) => property.area === "Sentul"));
  const last = await listProperties({
    city: "Sentul",
    pageSize: search.LISTINGS_PAGE_SIZE,
    page: 999,
  });
  assert.equal(last.page, 56);
  assert.equal(last.data.length, 5);
  const empty = await listProperties({
    city: "Kepong",
    pageSize: search.LISTINGS_PAGE_SIZE,
    page: 99,
  });
  assert.equal(empty.page, 1);
  assert.equal(empty.total, 0);
  assert.equal(empty.data.length, 0);
});

test("Cheras listing filters include Bandar Sri Permaisuri and keep other Kuala Lumpur areas out", () => {
  const pixel = {
    ...fixture[0],
    slug: "pixel-city-sentral",
    city: "Kuala Lumpur",
    area: "Bandar Sri Permaisuri",
  };
  const other = { ...fixture[1], city: "Kuala Lumpur", area: "Sentul" };
  for (const url of ["area=cheras", "city=Cheras", "city=cheras"]) {
    const filters = search.readPropertySearch(new URLSearchParams(url));
    assert.equal(filters.city, "Cheras");
    assert.deepEqual(search.filterFallbackProperties([pixel, other], filters), [
      pixel,
    ]);
    const query = search.propertyLocationFilter(filters.city);
    assert.ok(query.includes('area.ilike."Bandar Sri Permaisuri"'));
    assert.ok(!query.includes('city.ilike."Kuala Lumpur"'));
  }
  assert.ok(
    search
      .propertyLocationFilter("Sentul")
      .includes('area.not.ilike."Bandar Sri Permaisuri"'),
  );
});

test("combined room, budget and furnishing filters match a single published option", () => {
  const property = {
    ...fixture[0],
    units: [
      {
        title: "Master room",
        roomType: "Master Bedroom",
        monthlyRent: 1500,
        furnished: false,
        status: "published",
      },
      {
        title: "Single room",
        roomType: "Single Bedroom",
        monthlyRent: 800,
        furnished: true,
        status: "published",
      },
      {
        title: "Draft room",
        roomType: "Master Bedroom",
        monthlyRent: 800,
        furnished: true,
        status: "draft",
      },
    ],
  };
  const filters = {
    ...search.defaultPropertySearch,
    type: "Master Bedroom",
    minPrice: 700,
    maxPrice: 899,
    furnishedOnly: true,
  };
  assert.equal(search.filterFallbackProperties([property], filters).length, 0);
  property.units.push({
    title: "Master room",
    roomType: "Master Bedroom",
    monthlyRent: 800,
    furnished: true,
    status: "published",
  });
  assert.equal(search.filterFallbackProperties([property], filters).length, 1);
});

test("filter URLs retain all filters when paging, and support homepage area links", () => {
  const filters = {
    ...search.defaultPropertySearch,
    query: "Master room",
    city: "Sentul",
    type: "Master Bedroom",
    minPrice: 700,
    maxPrice: 899,
    furnishedOnly: true,
    facility: "Gym centre",
  };
  const params = search.propertySearchParams(filters, 2);
  assert.equal(params.get("page"), "2");
  assert.deepEqual(
    search.readPropertySearch(params),
    search.interpretPropertySearch(filters),
  );
  assert.equal(
    search.readPropertySearch(new URLSearchParams("area=seri-kembangan")).city,
    "Seri Kembangan",
  );
  assert.equal(search.propertySearchParams(filters).has("page"), false);
});

test("invalid page sizes, budgets and room types cannot produce broken requests", () => {
  for (const value of ["oops", "Infinity", "-1", "2.5", 0, NaN])
    assert.equal(search.positiveInteger(value, 9, 100), 9);
  assert.equal(search.positiveInteger(1000, 9, 100), 100);
  assert.deepEqual(
    search.readPropertySearch(
      new URLSearchParams("budget=899-700&type=constructor"),
    ),
    search.defaultPropertySearch,
  );
  assert.equal(
    search.safePropertyKeyword("Sentul%,title.eq.injected"),
    "Sentul  title eq injected",
  );
});

test("pagination controls stay compact at the beginning, middle and end of a large catalogue", () => {
  assert.deepEqual(search.paginationItems(1, 2), [1, 2]);
  assert.deepEqual(search.paginationItems(1, 112), [1, 2, 3, "end-gap", 112]);
  assert.deepEqual(search.paginationItems(56, 112), [
    1,
    "start-gap",
    56,
    "end-gap",
    112,
  ]);
  assert.deepEqual(search.paginationItems(112, 112), [
    1,
    "start-gap",
    110,
    111,
    112,
  ]);
});

test("search phrases become ordinary room, price and facility filters while retaining the location", async () => {
  const filters = search.interpretPropertySearch({
    ...search.defaultPropertySearch,
    query: "master room in Sentul under RM900 with gym",
  });
  assert.deepEqual(filters, {
    ...search.defaultPropertySearch,
    query: "Sentul",
    type: "Master Bedroom",
    maxPrice: 899,
    facility: "Gym centre",
  });
  const result = await listProperties({ ...filters, pageSize: 4 });
  assert.equal(result.total, 500);
  assert.equal(result.data.length, 4);
  assert.ok(
    result.data.every((property) => property.facilities.includes("Gym centre")),
  );
  assert.deepEqual(
    search.readPropertySearch(search.propertySearchParams(filters, 2)),
    filters,
  );

  for (const [query, minPrice, maxPrice] of [
    ["studio RM700-RM1,200", 700, 1200],
    ["between RM700 and RM900", 700, 900],
    ["up to RM900", 0, 900],
    ["above RM900", 901, 0],
    ["from RM900", 900, 0],
    ["RM800", 800, 800],
    ["800", 800, 800],
  ]) {
    const parsed = search.interpretPropertySearch({
      ...search.defaultPropertySearch,
      query,
    });
    assert.equal(parsed.minPrice, minPrice, query);
    assert.equal(parsed.maxPrice, maxPrice, query);
    assert.equal(parsed.query, "", query);
  }
  assert.equal(
    search.interpretPropertySearch({
      ...search.defaultPropertySearch,
      query: "Outdoor gym",
    }).facility,
    "Outdoor gym",
  );
  for (const query of [
    "Residence 8",
    "RM1200-700",
    "under RM0",
    "RM0",
    "RM99999999999999999999",
  ]) {
    const parsed = search.interpretPropertySearch({
      ...search.defaultPropertySearch,
      query,
    });
    assert.equal(parsed.query, query);
    assert.equal(parsed.minPrice, 0);
    assert.equal(parsed.maxPrice, 0);
  }
  assert.equal(
    search.readPropertySearch(new URLSearchParams("facility=oops")).facility,
    "",
  );
});

test("explicit filter choices take precedence and legacy facility names still match", () => {
  const parsed = search.interpretPropertySearch({
    ...search.defaultPropertySearch,
    query: "master room under RM900 with gym",
    type: "Single Bedroom",
    minPrice: 1000,
    maxPrice: 1500,
    facility: "Surau",
  });
  assert.equal(parsed.query, "");
  assert.equal(parsed.type, "Single Bedroom");
  assert.equal(parsed.minPrice, 1000);
  assert.equal(parsed.maxPrice, 1500);
  assert.equal(parsed.facility, "Surau");
  assert.equal(search.matchesFacility("Gym", "Gym centre"), true);
  assert.equal(search.matchesFacility("Outdoor gym", "Gym centre"), false);
});

test("mobile property pages contain four results without omissions, including the last page", async () => {
  const slugs = [];
  for (let page = 1; page <= 250; page++) {
    const result = await listProperties({
      page,
      pageSize: search.MOBILE_LISTINGS_PAGE_SIZE,
    });
    assert.equal(result.data.length, 4);
    assert.equal(result.pageSize, 4);
    slugs.push(...result.data.map((property) => property.slug));
  }
  assert.equal(new Set(slugs).size, 1000);
});

test("database requests filter published options and count results before requesting only the selected range", async () => {
  const { PostgrestClient } = require("@supabase/postgrest-js");
  let requestUrl;
  const client = new PostgrestClient("https://example.supabase.co/rest/v1", {
    fetch: async (url) => {
      requestUrl = new URL(url);
      return new Response("[]", {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Range": "9-17/1000",
        },
      });
    },
  });
  const repository = load("../src/lib/property-repository.ts", {
    "server-only": {},
    "@/lib/env": { hasSupabaseEnv: () => true },
    "@/lib/listing-schema": {},
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/properties": { properties: fixture },
    "@/lib/property-search": search,
    "@/lib/rental-options": rental,
  });
  const result = await repository.listProperties({
    city: "Sentul",
    query: "master",
    type: "Master Bedroom",
    minPrice: 700,
    maxPrice: 899,
    furnishedOnly: true,
    facility: "Gym centre",
    page: 2,
    pageSize: search.LISTINGS_PAGE_SIZE,
  });
  assert.equal(result.total, 1000);
  assert.equal(requestUrl.searchParams.get("limit"), "9");
  assert.equal(requestUrl.searchParams.get("offset"), "9");
  assert.equal(requestUrl.searchParams.get("status"), "eq.published");
  assert.equal(
    requestUrl.searchParams.get("matching_rentals.status"),
    "eq.published",
  );
  assert.equal(
    requestUrl.searchParams.get("matching_rentals.room_type"),
    "eq.master_bedroom",
  );
  assert.deepEqual(
    requestUrl.searchParams.getAll("matching_rentals.price_min"),
    ["gte.700", "lte.899"],
  );
  assert.equal(
    requestUrl.searchParams.get("matching_rentals.furnished"),
    "eq.true",
  );
  assert.equal(
    requestUrl.searchParams.get("rental_options.status"),
    "eq.published",
  );
  assert.equal(
    requestUrl.searchParams.get("search_rentals.status"),
    "eq.published",
  );
  assert.equal(requestUrl.searchParams.getAll("or").length, 2);
  assert.equal(
    requestUrl.searchParams.get("matching_facilities.facilities.name"),
    "eq.Gym centre",
  );
  assert.ok(
    requestUrl.searchParams
      .get("select")
      .includes(
        "matching_facilities:property_facilities!inner(facilities!inner(name))",
      ),
  );
  assert.equal(
    requestUrl.searchParams.get("order"),
    "display_order.asc,id.asc",
  );
  await repository.listProperties({ admin: true, page: 2, pageSize: 25 });
  assert.equal(
    requestUrl.searchParams.get("order"),
    "display_order.asc,id.asc",
  );
  assert.equal(requestUrl.searchParams.get("offset"), "25");
});
