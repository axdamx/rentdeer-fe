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

const units = Array.from({ length: 1000 }, (_, index) => ({
  slug: `room-${index}`,
  title: `Room ${index}`,
  roomType: index % 2 ? "Master Bedroom" : "Medium Bedroom",
  monthlyRent: 700 + index,
  maximumRent: 900 + index,
  furnished: true,
  available: index % 2 === 1,
  availability: index % 2 ? "available" : "occupied",
  status: "published",
}));
const property = {
  id: "property-id",
  slug: "test-residence",
  title: "Test Residence",
  location: "Sentul, Kuala Lumpur",
  city: "Kuala Lumpur",
  status: "published",
  units,
};
const overrides = {
  "server-only": {},
  "@/lib/env": { hasSupabaseEnv: () => false },
  "@/lib/listing-schema": {},
  "@/lib/supabase/server": {},
  "@/lib/properties": { properties: [property] },
  "@/lib/property-search": search,
  "@/lib/rental-options": rental,
};
const repository = load("../src/lib/property-repository.ts", overrides);
const { googleMapsUrl, propertyLocation } = load(
  "../src/lib/property-location.ts",
);

test("Google Maps links prefer the saved pin and fall back to the encoded address", () => {
  const address = "Block A & B, Jalan #2, Kuala Lumpur";
  const base = "https://www.google.com/maps/search/?api=1&query=";
  assert.equal(
    googleMapsUrl({ address, coordinates: [3.14, 101.69] }),
    `${base}3.14%2C101.69`,
  );
  assert.equal(
    googleMapsUrl({ address, coordinates: null }),
    base + encodeURIComponent(`${address}, Malaysia`),
  );
});

test("listing maps use the saved address and coordinates, including zero, with no fabricated pin", () => {
  const property = {
    addressLine: "  12 Jalan Test  ",
    postcode: "50000",
    city: "Kuala Lumpur",
    state: "Wilayah Persekutuan",
    location: "Kuala Lumpur",
    latitude: 3.14,
    longitude: 101.69,
  };
  assert.deepEqual(propertyLocation(property), {
    address: "12 Jalan Test, 50000, Kuala Lumpur, Wilayah Persekutuan",
    coordinates: [3.14, 101.69],
  });
  assert.deepEqual(
    propertyLocation({ ...property, latitude: 0, longitude: 0 }).coordinates,
    [0, 0],
  );
  for (const values of [
    { latitude: undefined },
    { longitude: undefined },
    { latitude: NaN },
    { longitude: Infinity },
    { latitude: 91 },
    { longitude: -181 },
  ]) {
    assert.equal(
      propertyLocation({ ...property, ...values }).coordinates,
      null,
    );
  }
});

const listingSchema = load("../src/lib/listing-schema.ts", {
  "@/lib/listing-reference-data": { transitStationById: new Map() },
  "@/lib/local-areas": load("../src/lib/local-areas.ts"),
});
const { defaultPropertyDetails, resolvePropertyDetails } = load(
  "../src/lib/property-details.ts",
);

test("older empty listing details recover original content and retain the labelled sample review", () => {
  for (const empty of [undefined, null, [], [null, " ", 42]]) {
    const details = resolvePropertyDetails({
      highlights: empty,
      houseRules: empty,
      rentalTerms: empty,
      bookingSteps: empty,
      availability: " ",
      responseTime: null,
    });
    assert.deepEqual(details, defaultPropertyDetails);
    assert.equal(details.review.isDemo, true);
  }
  const details = resolvePropertyDetails({
    highlights: ["  Walk to the station  ", null, ""],
    houseRules: ["Quiet hours after 10pm"],
    rentalTerms: [{ label: " Deposit ", value: " Two months ", ignored: true }],
    bookingSteps: ["Contact the property manager"],
    availability: " Available in November ",
    responseTime: " Replies within a day ",
  });
  assert.deepEqual(details.highlights, ["Walk to the station"]);
  assert.deepEqual(details.rentalTerms, [
    { label: "Deposit", value: "Two months" },
  ]);
  assert.equal(details.availability, "Available in November");
});

test("listing information rejects blank rows and incomplete rental terms", () => {
  const input = {
    slug: "test-residence",
    title: "Test Residence",
    propertyType: "Condominium",
    managedBy: "RentDeer",
    city: "Kuala Lumpur",
    status: "draft",
    rentalOptions: [
      {
        slug: "master-room",
        title: "Master room",
        roomType: "master_bedroom",
        priceMin: 700,
        bathroomType: "private",
        availability: "available",
        status: "draft",
      },
    ],
  };
  assert.equal(
    listingSchema.propertyInputSchema.safeParse(input).success,
    true,
  );
  for (const invalid of [
    { highlights: [" "] },
    { houseRules: [] },
    { rentalTerms: [{ label: "Deposit", value: "" }] },
    { bookingSteps: [""] },
    { availabilityLabel: "" },
    { responseTime: " " },
  ]) {
    assert.equal(
      listingSchema.propertyInputSchema.safeParse({ ...input, ...invalid })
        .success,
      false,
    );
  }
});

test("360 tour URLs accept hosted videos, trim whitespace and reject unsafe protocols", () => {
  const schema = listingSchema.virtualTourUrlSchema;
  for (const url of [
    "https://media.example.com/room.mp4",
    "https://media.example.com/room.webm?token=example",
    "http://localhost:3000/tour.mp4",
    "",
    undefined,
  ]) {
    assert.equal(schema.safeParse(url).success, true);
  }
  assert.equal(
    schema.parse("  https://media.example.com/room.mp4  "),
    "https://media.example.com/room.mp4",
  );
  assert.equal(schema.parse("   "), "");
  for (const url of [
    "bad URL",
    "/tour.mp4",
    "javascript:alert(1)",
    "data:video/mp4;base64,AAA",
    "ftp://example.com/tour.mp4",
  ]) {
    assert.equal(schema.safeParse(url).success, false);
  }
});

test("Drive tour links preserve file IDs and resource keys", () => {
  const { parseDriveTour } = load("../src/lib/drive-tour.ts");
  const schema = listingSchema.virtualTourUrlSchema;
  const expected = {
    fileId: "video_file-id",
    resourceKey: "0-access_key",
  };

  for (const url of [
    "https://drive.google.com/file/d/video_file-id/view?usp=sharing&resourcekey=0-access_key",
    "https://drive.google.com/open?id=video_file-id&resourcekey=0-access_key",
    "https://drive.usercontent.google.com/download?id=video_file-id&resourcekey=0-access_key",
  ]) {
    assert.equal(schema.parse(url), url);
    assert.deepEqual(parseDriveTour(url), expected);
  }
  for (const url of [
    "https://drive.google.com/drive/folders/123",
    "https://drive.google.com/open?id=invalid%2Fid",
    "http://drive.google.com/file/d/video_file-id/view",
  ]) {
    assert.equal(schema.safeParse(url).success, false);
    assert.equal(parseDriveTour(url), null);
  }
  assert.equal(
    parseDriveTour(
      "https://drive.google.com.example.com/file/d/video_file-id/view",
    ),
    null,
  );
});

test("public Drive videos stream raw byte ranges without an API key", async (t) => {
  const { streamDriveTour } = load("../src/lib/drive-tour-media.ts", {
    "server-only": {},
  });
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  delete process.env.GOOGLE_DRIVE_API_KEY;
  t.after(() => {
    if (apiKey !== undefined) process.env.GOOGLE_DRIVE_API_KEY = apiKey;
  });
  let type = "video/mp4";
  const upstream = t.mock.method(global, "fetch", async (url, { headers }) => {
    assert.equal(url.origin, "https://drive.usercontent.google.com");
    assert.equal(url.searchParams.get("id"), "video-file");
    assert.equal(url.searchParams.get("resourcekey"), "0-access_key");
    assert.equal(headers.get("range"), "bytes=0-3");
    return new Response("abcd", {
      status: 206,
      headers: {
        "Content-Type": type,
        "Content-Range": "bytes 0-3/250000000",
        "Content-Disposition": "attachment",
      },
    });
  });
  const source =
    "https://drive.google.com/file/d/video-file/view?resourcekey=0-access_key";
  const request = new Request("https://rentdeer.example/api/tour", {
    headers: { Range: "bytes=0-3" },
  });
  const response = await streamDriveTour(source, request);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), "bytes 0-3/250000000");
  assert.equal(response.headers.get("content-disposition"), null);
  assert.equal(await response.text(), "abcd");

  type = "text/html";
  assert.equal((await streamDriveTour(source, request)).status, 502);
  assert.equal(
    (
      await streamDriveTour(
        "https://drive.google.com.example.com/file/d/video-file/view",
        request,
      )
    ).status,
    404,
  );
  assert.equal(upstream.mock.callCount(), 2);
});

test("WhatsApp drafts use the saved number and preserve the room, property and listing link", () => {
  const {
    generalWhatsappHref,
    listingWhatsappHref,
    gmailComposeHref,
    normalizePhone,
  } = load("../src/lib/contact-links.ts");
  const general = new URL(generalWhatsappHref());
  assert.equal(general.origin, "https://wa.me");
  assert.equal(general.pathname, "/60193433804");
  assert.equal(
    general.searchParams.get("text"),
    "Hi RentDeer! I visited your website and would like to make an enquiry",
  );

  assert.equal(normalizePhone("0193433804"), "60193433804");
  assert.equal(normalizePhone("+60 19 343 3804"), "60193433804");
  assert.equal(normalizePhone("no phone"), null);
  assert.match(generalWhatsappHref("0123456789"), /60123456789/);

  const listingUrl =
    "https://rentdeer.example/properties/cafe-co/units/studio-3";
  const listing = new URL(
    listingWhatsappHref({
      phone: "+60 12 345 6789",
      propertyTitle: "Café & Co",
      unitTitle: "Soho/Studio #3",
      listingUrl,
    }),
  );
  assert.equal(listing.origin, "https://wa.me");
  assert.equal(listing.pathname, "/60123456789");
  assert.match(
    listing.searchParams.get("text"),
    /Soho\/Studio #3 at Café & Co/,
  );

  assert.ok(listing.searchParams.get("text").endsWith(listingUrl));

  const gmail = new URL(
    gmailComposeHref(
      "enquiries@example.com",
      "Room enquiry",
      "First line\nSecond line",
    ),
  );
  assert.equal(gmail.origin, "https://mail.google.com");
  assert.equal(gmail.searchParams.get("to"), "enquiries@example.com");
  assert.equal(
    new URL(gmailComposeHref()).searchParams.get("to"),
    "hello.rentdeer@gmail.com",
  );
  assert.equal(gmail.searchParams.get("body"), "First line\nSecond line");
});

test("the enquiry form stores the message before sending a copy to RentDeer", async (t) => {
  const { PostgrestClient } = require("@supabase/postgrest-js");
  const mailEnv = ["RESEND_API_KEY", "ENQUIRY_EMAIL_FROM"];
  const oldEnv = mailEnv.map((name) => process.env[name]);
  process.env.RESEND_API_KEY = "fixture-key";
  process.env.ENQUIRY_EMAIL_FROM = "RentDeer <test@example.com>";
  t.after(() => {
    for (const [index, name] of mailEnv.entries()) {
      if (oldEnv[index] === undefined) delete process.env[name];
      else process.env[name] = oldEnv[index];
    }
  });
  const contacts = load("../src/lib/contact-links.ts");
  const mailer = load("../src/lib/enquiry-email.ts", {
    "@/lib/contact-links": contacts,
    "@/lib/site-settings": {
      getSiteSettings: async () => ({ companyEmail: contacts.rentDeerEmail }),
    },
  });
  const input = {
    firstName: "Test",
    lastName: "Visitor",
    email: "visitor@example.com",
    topic: "General Enquiry",
    message: "Could you share details about the rooms?",
    consent: true,
  };
  let storedCount = 0;
  const client = new PostgrestClient("https://example.supabase.co/rest/v1", {
    fetch: async (url, init) => {
      assert.equal(new URL(url).pathname, "/rest/v1/enquiries");
      assert.equal(init.method, "POST");
      assert.equal(JSON.parse(init.body).message, input.message);
      storedCount++;
      return new Response(null, { status: 201 });
    },
  });
  let providerStatus = 200;
  let sendCount = 0;
  t.mock.method(console, "error", () => {});
  t.mock.method(global, "fetch", async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(storedCount, ++sendCount);
    const mail = JSON.parse(init.body);
    assert.deepEqual(mail.to, ["hello.rentdeer@gmail.com"]);
    assert.equal(mail.reply_to, input.email);
    assert.ok(mail.text.endsWith(input.message));
    return new Response(null, { status: providerStatus });
  });
  const { POST } = load("../src/app/api/enquiries/route.ts", {
    "@/lib/enquiry-email": mailer,
    "@/lib/listing-schema": listingSchema,
    "@/lib/supabase/server": { createClient: async () => client },
  });
  const submit = () =>
    POST(
      new Request("https://rentdeer.example/api/enquiries", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    );
  const sent = await submit();
  assert.equal(sent.status, 201);
  assert.deepEqual(await sent.json(), { success: true, emailSent: true });
  providerStatus = 502;
  const saved = await submit();
  assert.equal(saved.status, 201);
  assert.deepEqual(await saved.json(), { success: true, emailSent: false });
  assert.equal(storedCount, 2);
});

test("property and room galleries keep their own photos in cover-first order", async (t) => {
  const { PostgrestClient } = require("@supabase/postgrest-js");
  const storageBase = "https://example.supabase.co";
  const previousBase = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = storageBase;
  t.after(() => {
    if (previousBase === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousBase;
  });
  const media = (name, sortOrder, cover = false) => ({
    bucket: "listing-media",
    object_path: `${name}.jpg`,
    sort_order: sortOrder,
    is_cover: cover,
  });
  const rentalOptions = [
    {
      id: "room-a",
      slug: "with-images",
      sort_order: 0,
      media_assets: [
        media("second", 0),
        media("cover", 6, true),
        media("legacy", 5),
        media("sixth", 4),
        media("third", 1),
        media("fifth", 3),
        media("fourth", 2),
      ],
    },
    { id: "room-b", slug: "without-images", sort_order: 0, media_assets: [] },
  ];
  const client = new PostgrestClient(`${storageBase}/rest/v1`, {
    fetch: async (requestUrl) => {
      const url = new URL(requestUrl);
      if (url.pathname.endsWith("/rental_options")) {
        return Response.json(rentalOptions, {
          headers: { "Content-Range": "0-1/2" },
        });
      }
      if (url.searchParams.get("select") === "id") {
        return Response.json({ id: "property-id" });
      }
      return Response.json({
        id: "property-id",
        slug: "test-residence",
        media_assets: [
          media("lobby", 0),
          media("building", 1, true),
          media("pool", 2),
          media("gym", 3),
        ],
        rental_options: [...rentalOptions].reverse(),
      });
    },
  });
  const db = load("../src/lib/property-repository.ts", {
    ...overrides,
    "@/lib/env": { hasSupabaseEnv: () => true },
    "@/lib/supabase/server": { createClient: async () => client },
  });
  const result = await db.getPropertyBySlug("test-residence");
  const imageUrl = (name) =>
    `${storageBase}/storage/v1/object/public/listing-media/${name}.jpg`;
  assert.deepEqual(
    result.gallery,
    ["building", "lobby", "pool", "gym"].map(imageUrl),
  );
  assert.equal(result.units[0].image, imageUrl("cover"));
  assert.deepEqual(
    result.units[0].gallery,
    ["cover", "second", "third", "fourth", "fifth", "sixth"].map(imageUrl),
  );
  assert.equal(result.units[1].image, null);
  assert.equal(result.units[1].gallery, undefined);

  const roomPage = await db.listRentalOptions("test-residence", {
    type: "All",
    availability: "all",
    page: 1,
  });
  assert.deepEqual(roomPage.data, result.units);
});

test("room reordering is scoped to the listing and rejects stale positions", async () => {
  const first = "00000000-0000-4000-8000-000000000001";
  const second = "00000000-0000-4000-8000-000000000002";
  let admin = false;
  let rpcError = null;
  const calls = [];
  const { PATCH } = load(
    "../src/app/api/admin/properties/[slug]/rental-options/order/route.ts",
    {
      "next/cache": { revalidatePath: (path) => calls.push(path) },
      "@/lib/auth": { getAdminUser: async () => admin },
      "@/lib/supabase/server": {
        createClient: async () => ({
          from: () => ({
            select: () => ({
              eq: (field, value) => {
                assert.deepEqual([field, value], ["slug", "test-residence"]);
                return {
                  maybeSingle: async () => ({
                    data: { id: "property-id" },
                    error: null,
                  }),
                };
              },
            }),
          }),
          rpc: async (name, args) => {
            calls.push([name, args]);
            return { error: rpcError };
          },
        }),
      },
    },
  );
  const move = (order) =>
    PATCH(
      new Request(
        "https://rentdeer.example/api/admin/properties/test-residence/rental-options/order",
        {
          method: "PATCH",
          body: JSON.stringify({ order, expectedOrder: [first, second] }),
        },
      ),
      { params: Promise.resolve({ slug: "test-residence" }) },
    );
  assert.equal((await move([second, first])).status, 401);
  admin = true;
  assert.equal((await move([second])).status, 400);
  rpcError = { code: "40001" };
  assert.equal((await move([second, first])).status, 409);
  rpcError = null;
  assert.equal((await move([second, first])).status, 200);
  assert.deepEqual(calls[0], [
    "set_rental_option_order",
    {
      listing_id: "property-id",
      ordered_room_ids: [second, first],
      expected_room_ids: [first, second],
    },
  ]);
  assert.equal(calls.at(-1), "/properties/test-residence");
});

test("property information and 360 tours survive validation, saving and reopening", async () => {
  const { PostgrestClient } = require("@supabase/postgrest-js");
  const propertyId = "00000000-0000-4000-8000-000000000001";
  const roomId = "00000000-0000-4000-8000-000000000002";
  const otherRoomId = "00000000-0000-4000-8000-000000000003";
  let row = { id: propertyId, slug: "test-residence", rental_options: [] };
  const client = new PostgrestClient("https://example.supabase.co/rest/v1", {
    fetch: async (url, init) => {
      const table = new URL(url).pathname.split("/").pop();
      const method = init?.method ?? "GET";
      let result;
      if (table === "properties") {
        if (method === "PATCH") row = { ...row, ...JSON.parse(init.body) };
        result = row;
      } else if (table === "rental_options") {
        if (method === "POST") row.rental_options = JSON.parse(init.body);
        result = row.rental_options.map(({ id }) => ({ id }));
      } else {
        result = [];
      }
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  const db = load("../src/lib/property-repository.ts", {
    ...overrides,
    "@/lib/listing-schema": listingSchema,
    "@/lib/env": { hasSupabaseEnv: () => true },
    "@/lib/supabase/server": { createClient: async () => client },
  });
  let input = {
    id: propertyId,
    slug: "test-residence",
    title: "Test Residence",
    propertyType: "Condominium",
    managedBy: "RentDeer",
    city: "Kuala Lumpur",
    status: "published",
    latitude: 3.14,
    longitude: 101.69,
    highlights: ["Near Sentul station"],
    houseRules: ["Quiet hours after 10pm"],
    rentalTerms: [{ label: "Deposit", value: "Two months" }],
    bookingSteps: ["Contact the manager", "Arrange a viewing"],
    availabilityLabel: "Rooms available in November",
    responseTime: "Replies within a day",
    rentalOptions: [roomId, otherRoomId].map((id, index) => ({
      id,
      slug: `room-${index}`,
      title: `Room ${index}`,
      roomType: "master_bedroom",
      priceMin: 700,
      bathroomType: "private",
      availability: "available",
      status: "published",
      virtualTourUrl: index ? "https://media.example.com/other.mp4" : "",
    })),
  };
  for (const url of [
    "  https://media.example.com/tour.mp4  ",
    "https://media.example.com/replacement.webm",
    "",
  ]) {
    input.rentalOptions[0].virtualTourUrl = url;
    const parsed = listingSchema.propertyInputSchema.parse(input);
    await db.saveProperty(parsed, "admin-id");
    assert.equal(row.rental_options[0].virtual_tour_url, url.trim() || null);
    const publicProperty = await db.getPropertyBySlug(input.slug);
    assert.deepEqual(
      propertyLocation(publicProperty).coordinates,
      [3.14, 101.69],
    );
    assert.equal(
      publicProperty.units[0].virtualTour?.source,
      url.trim() || undefined,
    );
    assert.equal(
      publicProperty.units[1].virtualTour.source,
      "https://media.example.com/other.mp4",
    );
    const reopened = db.propertyToInput(publicProperty);
    for (const [field, column] of [
      ["highlights", "highlights"],
      ["houseRules", "house_rules"],
      ["rentalTerms", "rental_terms"],
      ["bookingSteps", "booking_steps"],
      ["availabilityLabel", "availability_label"],
      ["responseTime", "response_time"],
    ]) {
      assert.deepEqual(row[column], input[field]);
      assert.deepEqual(reopened[field], input[field]);
    }
    assert.equal(publicProperty.details.review.isDemo, true);
    assert.equal(reopened.latitude, 3.14);
    assert.equal(reopened.longitude, 101.69);
    assert.equal(reopened.rentalOptions[0].virtualTourUrl, url.trim());
    assert.equal(
      reopened.rentalOptions[1].virtualTourUrl,
      "https://media.example.com/other.mp4",
    );
    input = reopened;
    input.highlights = ["Updated property highlight"];
    input.rentalTerms = [{ label: "Parking", value: "Ask about availability" }];
  }
});

test("1000 rental options paginate without duplicates or omissions", async () => {
  const seen = [];
  for (let page = 1; page <= 112; page++) {
    const result = await repository.listRentalOptions(property.slug, {
      type: "All",
      availability: "all",
      page,
    });
    assert.equal(result.total, 1000);
    assert.equal(result.data.length, page === 112 ? 1 : 9);
    seen.push(...result.data.map((unit) => unit.slug));
  }
  assert.equal(new Set(seen).size, 1000);
});

test("mobile room pagination keeps every matching option accessible in pages of four", () => {
  const slugs = [];
  const filters = rental.readRentalOptionFilters(
    new URLSearchParams("pageSize=4"),
  );
  for (let page = 1; page <= 250; page++) {
    const result = rental.paginateRentalOptions(units, { ...filters, page });
    assert.equal(result.data.length, 4);
    assert.equal(result.pageSize, 4);
    slugs.push(...result.data.map((unit) => unit.slug));
  }
  assert.equal(new Set(slugs).size, 1000);
  assert.equal(
    rental.readRentalOptionFilters(new URLSearchParams("pageSize=1000"))
      .pageSize,
    9,
  );
});

test("room type and availability filter the full catalogue before pagination and exclude draft rooms", () => {
  const result = rental.paginateRentalOptions(
    [...units, { ...units[1], slug: "draft", status: "draft" }],
    { type: "Master Bedroom", availability: "available", page: 2 },
  );
  assert.equal(result.total, 500);
  assert.equal(result.data.length, 9);
  assert.equal(result.data[0].slug, "room-19");
  assert.ok(
    result.data.every(
      (unit) => unit.roomType === "Master Bedroom" && unit.available,
    ),
  );
  assert.equal(
    rental.paginateRentalOptions(units, {
      type: "Medium Bedroom",
      availability: "available",
      page: 99,
    }).total,
    0,
  );
  assert.deepEqual(
    rental.readRentalOptionFilters(
      new URLSearchParams(
        "roomType=constructor&availability=oops&optionsPage=nope",
      ),
    ),
    { type: "All", availability: "all", page: 1 },
  );
});

test("the detail overview returns aggregate figures without returning all rental options", async () => {
  const result = await repository.getPropertyOverviewBySlug(property.slug);
  assert.equal(result.total, 1000);
  assert.equal(result.available, 500);
  assert.equal(result.startingPrice, 700);
  assert.equal(result.property.units.length, 0);
});

test("enquiry context validates the exact published property and room pair", async () => {
  assert.equal(
    await repository.getEnquiryContext("missing", units[0].slug),
    null,
  );
  assert.equal(
    await repository.getEnquiryContext(
      property.slug,
      "another-properties-room",
    ),
    null,
  );
  units[0].status = "draft";
  assert.equal(
    await repository.getEnquiryContext(property.slug, units[0].slug),
    null,
  );
  units[0].status = "published";
  const context = await repository.getEnquiryContext(
    property.slug,
    units[1].slug,
  );
  assert.equal(context.unitTitle, "Room 1");
  assert.equal(context.propertyTitle, property.title);
  assert.equal(context.price, "RM701 – RM901");
  const message = rental.enquiryMessage(context);
  assert.ok(message.includes("Room 1 at Test Residence"));
  assert.ok(message.includes("Location: Sentul, Kuala Lumpur"));
  assert.ok(message.includes("Monthly rent: RM701 – RM901 / month"));
  assert.ok(message.includes("Availability: Available now"));
  assert.ok(message.includes("viewing times"));
  assert.ok(!message.includes("undefined"));
});

test("property-only enquiry links retain context and produce a complete message", async () => {
  const context = await repository.getEnquiryContext(property.slug);
  assert.equal(context.rentalOptionSlug, "");
  assert.ok(!rental.enquiryMessage(context).includes("undefined"));
  assert.equal(
    rental.enquiryHref("test-residence", "room-a"),
    "/contact?property=test-residence&unit=room-a#enquiry-form",
  );
});

test("database rental queries request nine matching published rooms from only the selected property", async () => {
  const { PostgrestClient } = require("@supabase/postgrest-js");
  const requests = [];
  const client = new PostgrestClient("https://example.supabase.co/rest/v1", {
    fetch: async (url) => {
      const parsed = new URL(url);
      requests.push(parsed);
      return parsed.pathname.endsWith("/properties")
        ? new Response(JSON.stringify({ id: property.id }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        : new Response("[]", {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Content-Range": "9-17/500",
            },
          });
    },
  });
  const db = load("../src/lib/property-repository.ts", {
    ...overrides,
    "@/lib/env": { hasSupabaseEnv: () => true },
    "@/lib/supabase/server": { createClient: async () => client },
  });
  const result = await db.listRentalOptions(property.slug, {
    type: "Master Bedroom",
    availability: "available",
    page: 2,
  });
  assert.equal(result.total, 500);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].searchParams.get("select"), "id");
  const params = requests[1].searchParams;
  assert.equal(params.get("property_id"), "eq.property-id");
  assert.equal(params.get("status"), "eq.published");
  assert.equal(params.get("room_type"), "eq.master_bedroom");
  assert.equal(params.get("availability"), "eq.available");
  assert.equal(params.get("offset"), "9");
  assert.equal(params.get("limit"), "9");
  assert.equal(params.get("order"), "sort_order.asc,id.asc");
});
