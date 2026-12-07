"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  GripVertical,
  LocateFixed,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import AdminAddressLookup from "@/components/admin/admin-address-lookup";
import AdminListingImages from "@/components/admin/admin-listing-images";
import AdminListingInformation from "@/components/admin/admin-listing-information";
import AdminTransitConnections from "@/components/admin/admin-transit-connections";
import Listing360Tour from "@/components/listing-360-tour";
import Link from "@/components/navigation-link";
import PropertyLocationMap from "@/components/property-location-map";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { withAdminFeedback } from "@/lib/admin-feedback";
import { apiRequest } from "@/lib/api-client";
import { parseDriveTour } from "@/lib/drive-tour";
import { facilityOptions } from "@/lib/listing-reference-data";
import {
  type PropertyInput,
  propertyInputSchema,
  type RentalOptionInput,
  slugify,
  virtualTourUrlSchema,
} from "@/lib/listing-schema";
import type { Property } from "@/lib/properties";
import { defaultPropertyDetails } from "@/lib/property-details";
import { propertyLocation } from "@/lib/property-location";
import { queryKeys } from "@/lib/query-keys";
import { ROOM_IMAGE_LIMIT } from "@/lib/room-images";
import { useAdminReorder } from "@/lib/use-admin-reorder";
import { useRouter } from "@/lib/use-navigation-router";

const steps = [
  "Property details",
  "Location",
  "Rental options",
  "Listing information",
  "Media",
];

type RentalOptionDraft = RentalOptionInput & { editorKey: string };
type ListingDraft = Omit<PropertyInput, "rentalOptions"> & {
  rentalOptions: RentalOptionDraft[];
};

function roomAtPointer(x: number, y: number) {
  return document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-room-order-key]")?.dataset.roomOrderKey;
}

const emptyOption = (editorKey: string): RentalOptionDraft => ({
  editorKey,
  slug: "",
  title: "",
  internalCode: "",
  variant: "",
  roomType: "master_bedroom",
  description: "",
  priceMin: 0,
  priceMax: null,
  priceNote: "",
  bedrooms: 1,
  bathrooms: 1,
  areaSqft: null,
  bedType: "",
  bathroomType: "private",
  furnished: true,
  availability: "available",
  quantityAvailable: 1,
  virtualTourUrl: "",
  status: "draft",
  sortOrder: 0,
});

const emptyProperty = (): ListingDraft => ({
  slug: "",
  title: "",
  description: "",
  propertyType: "Managed residence",
  managedBy: "RentDeer Property Management",
  addressLine: "",
  postcode: "",
  city: "",
  area: "",
  state: "Selangor",
  latitude: null,
  longitude: null,
  status: "draft",
  isFeatured: false,
  facilities: [],
  transitConnections: [],
  highlights: [...defaultPropertyDetails.highlights],
  houseRules: [...defaultPropertyDetails.houseRules],
  rentalTerms: defaultPropertyDetails.rentalTerms.map((term) => ({ ...term })),
  bookingSteps: [...defaultPropertyDetails.bookingSteps],
  availabilityLabel: defaultPropertyDetails.availability,
  responseTime: defaultPropertyDetails.responseTime,
  rentalOptions: [emptyOption("first-rental-option")],
});

export default function AdminListingForm({
  mode = "create",
  initialSlug,
}: {
  mode?: "create" | "edit";
  initialSlug?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ListingDraft>(emptyProperty);
  const [savedRoomOrder, setSavedRoomOrder] = useState<string[]>([]);
  const [editingRoomPosition, setEditingRoomPosition] = useState<string | null>(
    null,
  );
  const [customFacility, setCustomFacility] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState("");
  const [informationError, setInformationError] = useState("");
  const mapLocation = propertyLocation({
    ...form,
    location: form.city,
    latitude: form.latitude ?? undefined,
    longitude: form.longitude ?? undefined,
  });

  const listingKey = queryKeys.admin.property(initialSlug ?? "new");
  const listingQuery = useQuery({
    queryKey: listingKey,
    queryFn: () =>
      withAdminFeedback(
        () =>
          apiRequest<{ data: PropertyInput }>(
            `/api/admin/properties/${initialSlug}`,
          ),
        { loadingMessage: "Loading listing..." },
      ),
    enabled: mode === "edit" && Boolean(initialSlug),
    retry: false,
  });

  useEffect(() => {
    const listing = listingQuery.data?.data;
    if (!listing) return;
    setSavedRoomOrder(
      listing.rentalOptions.flatMap((option) => (option.id ? [option.id] : [])),
    );
    setForm({
      ...listing,
      rentalOptions: listing.rentalOptions.map((option, index) => ({
        ...option,
        editorKey: option.id ?? `rental-option-${index}`,
      })),
    });
  }, [listingQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: ListingDraft) =>
      withAdminFeedback(
        () =>
          apiRequest<{ data: Property }>(
            mode === "edit" && initialSlug
              ? `/api/admin/properties/${initialSlug}`
              : "/api/admin/properties",
            {
              method: mode === "edit" ? "PATCH" : "POST",
              body: JSON.stringify({
                ...payload,
                rentalOptions: payload.rentalOptions.map(
                  ({ editorKey: _editorKey, ...option }, sortOrder) => ({
                    ...option,
                    sortOrder,
                  }),
                ),
              }),
            },
          ),
        {
          loadingMessage:
            mode === "edit" ? "Updating listing..." : "Creating listing...",
          successMessage:
            mode === "edit"
              ? "Listing updated successfully."
              : "Listing created successfully.",
          errorMessage: "Unable to save the listing.",
        },
      ),
    onSuccess: async ({ data }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "properties"] }),
        queryClient.invalidateQueries({ queryKey: ["properties"] }),
        queryClient.invalidateQueries({
          queryKey: ["rental-options", data.slug],
        }),
        queryClient.invalidateQueries({
          queryKey: listingKey,
          refetchType: "none",
        }),
      ]);
      if (mode === "create") {
        router.replace(`/admin/listings/${data.slug}`);
        router.refresh();
      } else {
        setSavedRoomOrder(
          data.units.flatMap((unit) => (unit.id ? [unit.id] : [])),
        );
        const savedRoomIds = new Map(
          data.units.map((unit) => [unit.slug, unit.id]),
        );
        setForm((current) => ({
          ...current,
          rentalOptions: current.rentalOptions.map((option) =>
            option.id
              ? option
              : {
                  ...option,
                  id: savedRoomIds.get(option.slug),
                },
          ),
        }));
      }
    },
  });

  const roomOrderMutation = useMutation({
    mutationFn: (order: string[]) =>
      withAdminFeedback(
        () =>
          apiRequest(
            `/api/admin/properties/${encodeURIComponent(initialSlug ?? "")}/rental-options/order`,
            {
              method: "PATCH",
              body: JSON.stringify({ order, expectedOrder: savedRoomOrder }),
            },
          ),
        {
          loadingMessage: "Saving room order...",
          successMessage: "Room order saved.",
        },
      ),
    onSuccess: async (_result, order) => {
      const positions = new Map(order.map((id, index) => [id, index]));
      setSavedRoomOrder(order);
      setForm((current) => ({
        ...current,
        rentalOptions: [...current.rentalOptions].sort(
          (a, b) =>
            (positions.get(a.id ?? "") ?? Infinity) -
            (positions.get(b.id ?? "") ?? Infinity),
        ),
      }));
      await queryClient.invalidateQueries({
        queryKey: ["rental-options", initialSlug],
      });
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: listingKey,
        refetchType: "none",
      }),
  });
  const saving = saveMutation.isPending || roomOrderMutation.isPending;
  const autoSaveRoomOrder =
    mode === "edit" &&
    Boolean(initialSlug) &&
    form.rentalOptions.length === savedRoomOrder.length &&
    form.rentalOptions.every(
      (option) => option.id && savedRoomOrder.includes(option.id),
    );
  const canReorderRooms = form.rentalOptions.length > 1 && !saving;
  const moveRoom = (key: string, targetIndex: number) => {
    const options = [...form.rentalOptions];
    const index = options.findIndex((option) => option.editorKey === key);
    if (
      !canReorderRooms ||
      !Number.isInteger(targetIndex) ||
      index < 0 ||
      targetIndex < 0 ||
      targetIndex >= options.length ||
      index === targetIndex
    )
      return;
    const [moved] = options.splice(index, 1);
    options.splice(targetIndex, 0, moved);
    if (autoSaveRoomOrder) {
      roomOrderMutation.mutate(options.map((option) => option.id ?? ""));
    } else {
      setForm((current) => ({ ...current, rentalOptions: options }));
    }
  };
  const reorder = useAdminReorder({
    canReorder: canReorderRooms,
    targetAt: roomAtPointer,
    onMove: (key, target) =>
      moveRoom(
        key,
        form.rentalOptions.findIndex((option) => option.editorKey === target),
      ),
    autoScroll: true,
  });
  const draggedIndex = form.rentalOptions.findIndex(
    (option) => option.editorKey === reorder.draggedId,
  );

  const setField = <K extends keyof ListingDraft>(
    field: K,
    value: ListingDraft[K],
  ) => setForm((current) => ({ ...current, [field]: value }));

  const setOption = <K extends keyof RentalOptionInput>(
    index: number,
    field: K,
    value: RentalOptionInput[K],
  ) => {
    setForm((current) => ({
      ...current,
      rentalOptions: current.rentalOptions.map((option, optionIndex) =>
        optionIndex === index ? { ...option, [field]: value } : option,
      ),
    }));
  };

  const toggleFacility = (facility: string) => {
    setField(
      "facilities",
      form.facilities.includes(facility)
        ? form.facilities.filter((item) => item !== facility)
        : [...form.facilities, facility],
    );
  };

  const addCustomFacility = () => {
    const facility = customFacility.trim();
    if (!facility || form.facilities.includes(facility)) return;
    setField("facilities", [...form.facilities, facility]);
    setCustomFacility("");
  };

  const useCurrentLocation = () => {
    if (!("geolocation" in navigator)) {
      setLocationNotice("This browser does not support location access.");
      return;
    }

    setLocating(true);
    setLocationNotice("Requesting your current location...");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((current) => ({
          ...current,
          latitude: Number(coords.latitude.toFixed(6)),
          longitude: Number(coords.longitude.toFixed(6)),
        }));
        setLocating(false);
        setLocationNotice(
          "Coordinates filled. Confirm that the map point is at the property before saving.",
        );
      },
      (reason) => {
        setLocating(false);
        setLocationNotice(
          reason.code === reason.PERMISSION_DENIED
            ? "Location permission was denied. You can still enter the coordinates manually."
            : "We could not detect the current location. Please try again or enter it manually.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 },
    );
  };

  const openAddressInMaps = () => {
    const address = [
      form.addressLine,
      form.postcode,
      form.area,
      form.city,
      form.state,
      "Malaysia",
    ]
      .filter(Boolean)
      .join(", ");
    const query =
      form.latitude != null && form.longitude != null
        ? `${form.latitude},${form.longitude}`
        : address;
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const save = (status?: PropertyInput["status"]) => {
    if (saving) return;
    const validation = propertyInputSchema.safeParse(form);
    const informationFields = new Set([
      "highlights",
      "houseRules",
      "rentalTerms",
      "bookingSteps",
      "availabilityLabel",
      "responseTime",
    ]);
    if (
      !validation.success &&
      validation.error.issues.some((issue) =>
        informationFields.has(String(issue.path[0])),
      )
    ) {
      setInformationError(
        "Complete each listing information field, or remove any unused rows before saving.",
      );
      setStep(3);
      return;
    }
    setInformationError("");
    if (
      form.rentalOptions.some(
        (option) =>
          !virtualTourUrlSchema.safeParse(option.virtualTourUrl?.trim())
            .success,
      )
    ) {
      setStep(2);
      return;
    }
    const nextForm = status
      ? {
          ...form,
          status,
          rentalOptions: form.rentalOptions.map((option) => ({
            ...option,
            status,
          })),
        }
      : form;
    setForm(nextForm);
    saveMutation.mutate(nextForm);
  };

  if (listingQuery.isPending && mode === "edit") {
    return <section className="admin-editor-panel">Loading listing...</section>;
  }
  if (listingQuery.isError) {
    return (
      <section className="admin-editor-panel">Unable to load listing.</section>
    );
  }

  return (
    <div className="admin-listing-flow">
      <div className="admin-listing-toolbar">
        <Link href="/admin/listings">
          <ArrowLeft aria-hidden="true" /> Back to listings
        </Link>
        <div>
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={saving}
          >
            <Save aria-hidden="true" /> Save draft
          </Button>
          <Button
            className="admin-primary-button"
            onClick={() => save(form.status)}
            disabled={saving}
          >
            {saveMutation.isPending
              ? "Saving..."
              : mode === "edit"
                ? "Update listing"
                : "Create listing"}
          </Button>
        </div>
      </div>

      <div className="admin-listing-stepper">
        {steps.map((label, index) => (
          <button
            type="button"
            className={step === index ? "is-active" : ""}
            key={label}
            onClick={() => setStep(index)}
          >
            <span>{index + 1}</span>
            {label}
          </button>
        ))}
      </div>

      <section className="admin-editor-panel admin-listing-editor">
        {step === 0 && (
          <>
            <div className="admin-editor-heading">
              <div>
                <span>Step 1 of 5</span>
                <h2>Property details</h2>
                <p>Manage the main property renters see in search results.</p>
              </div>
            </div>
            <div className="admin-form-grid">
              <div className="admin-form-full">
                <Label htmlFor="property-name">Property name</Label>
                <Input
                  id="property-name"
                  value={form.title}
                  onChange={(event) => {
                    const title = event.target.value;
                    setForm((current) => ({
                      ...current,
                      title,
                      slug: mode === "create" ? slugify(title) : current.slug,
                    }));
                  }}
                />
              </div>
              <div className="admin-generated-url">
                <span>Public page address · generated automatically</span>
                <code>/properties/{form.slug || "property-name"}</code>
              </div>
              <div>
                <Label htmlFor="listing-status">Publication status</Label>
                <select
                  id="listing-status"
                  value={form.status}
                  onChange={(event) =>
                    setField(
                      "status",
                      event.target.value as PropertyInput["status"],
                    )
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <Label htmlFor="property-type">Property type</Label>
                <Input
                  id="property-type"
                  value={form.propertyType}
                  onChange={(event) =>
                    setField("propertyType", event.target.value)
                  }
                />
              </div>
              <div>
                <Label htmlFor="managed-by">Managed by</Label>
                <Input
                  id="managed-by"
                  value={form.managedBy}
                  onChange={(event) =>
                    setField("managedBy", event.target.value)
                  }
                />
              </div>
              <div className="admin-form-full">
                <Label htmlFor="property-description">Description</Label>
                <Textarea
                  id="property-description"
                  rows={5}
                  value={form.description}
                  onChange={(event) =>
                    setField("description", event.target.value)
                  }
                />
              </div>
              <div className="admin-form-full">
                <div className="admin-field-heading">
                  <div>
                    <Label>Facilities</Label>
                    <p>
                      Select every shared facility available at the property.
                    </p>
                  </div>
                  <span>{form.facilities.length} selected</span>
                </div>
                <div className="admin-choice-grid">
                  {[
                    ...facilityOptions,
                    ...form.facilities.filter(
                      (facility) => !facilityOptions.includes(facility),
                    ),
                  ].map((facility) => {
                    const selected = form.facilities.includes(facility);
                    return (
                      <label
                        className={selected ? "is-selected" : ""}
                        key={facility}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleFacility(facility)}
                        />
                        <span>{selected && <Check aria-hidden="true" />}</span>
                        {facility}
                      </label>
                    );
                  })}
                </div>
                <div className="admin-inline-add">
                  <Input
                    aria-label="Custom facility"
                    value={customFacility}
                    onChange={(event) => setCustomFacility(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addCustomFacility();
                      }
                    }}
                    placeholder="Add another facility"
                  />
                  <Button variant="outline" onClick={addCustomFacility}>
                    <Plus aria-hidden="true" /> Add
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="admin-editor-heading">
              <div>
                <span>Step 2 of 5</span>
                <h2>Location</h2>
                <p>Add the address and map coordinates shown to renters.</p>
              </div>
            </div>
            <div className="admin-form-grid">
              <div className="admin-form-full">
                <Label htmlFor="address">Address</Label>
                <Input
                  id="address"
                  value={form.addressLine ?? ""}
                  onChange={(event) =>
                    setField("addressLine", event.target.value)
                  }
                />
              </div>
              <div>
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  value={form.city}
                  onChange={(event) => setField("city", event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="area">Area</Label>
                <Input
                  id="area"
                  value={form.area ?? ""}
                  onChange={(event) => setField("area", event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="postcode">Postcode</Label>
                <Input
                  id="postcode"
                  value={form.postcode ?? ""}
                  onChange={(event) => setField("postcode", event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="state">State</Label>
                <Input
                  id="state"
                  value={form.state}
                  onChange={(event) => setField("state", event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="latitude">Latitude</Label>
                <Input
                  id="latitude"
                  type="number"
                  step="any"
                  value={form.latitude ?? ""}
                  onChange={(event) =>
                    setField(
                      "latitude",
                      event.target.value ? Number(event.target.value) : null,
                    )
                  }
                />
              </div>
              <div>
                <Label htmlFor="longitude">Longitude</Label>
                <Input
                  id="longitude"
                  type="number"
                  step="any"
                  value={form.longitude ?? ""}
                  onChange={(event) =>
                    setField(
                      "longitude",
                      event.target.value ? Number(event.target.value) : null,
                    )
                  }
                />
              </div>
              <div className="admin-form-full admin-coordinate-tools">
                <AdminAddressLookup
                  address={form.addressLine?.trim() ? mapLocation.address : ""}
                  onSelect={(match) => {
                    setForm((current) => ({
                      ...current,
                      latitude: match.latitude,
                      longitude: match.longitude,
                    }));
                    setLocationNotice(
                      `Pin selected: ${match.label}. Check the map, then save the listing.`,
                    );
                  }}
                />
                <div>
                  <Button
                    variant="outline"
                    onClick={useCurrentLocation}
                    disabled={locating}
                  >
                    <LocateFixed aria-hidden="true" />
                    {locating ? "Finding location..." : "Use current location"}
                  </Button>
                  <Button variant="outline" onClick={openAddressInMaps}>
                    <ExternalLink aria-hidden="true" /> Verify in Google Maps
                  </Button>
                </div>
                <p>
                  Enter the full address above, find its matching pin, and save
                  the listing. The property and all its rooms will use that pin.
                  You can also adjust the coordinates manually or use current
                  location while you are at the property.
                </p>
                {locationNotice && <output>{locationNotice}</output>}
              </div>
              <div className="admin-form-full">
                <PropertyLocationMap
                  address={mapLocation.address}
                  coordinates={mapLocation.coordinates}
                  propertyTitle={form.title || "Property location preview"}
                  onCoordinatesChange={([latitude, longitude]) => {
                    setForm((current) => ({
                      ...current,
                      latitude,
                      longitude,
                    }));
                    setLocationNotice(
                      "Pin adjusted. Save the listing to publish this location.",
                    );
                  }}
                />
                <p className="admin-map-help">
                  {mapLocation.coordinates
                    ? "Drag the home pin or click the map to adjust its position, then save the listing."
                    : "Find the address above, or zoom to the property and click the map to place its pin. Save the listing when the position is correct."}
                </p>
              </div>
              <AdminTransitConnections
                value={form.transitConnections}
                onChange={(connections) =>
                  setField("transitConnections", connections)
                }
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="admin-editor-heading">
              <div>
                <span>Step 3 of 5</span>
                <h2>Rental options</h2>
                <p>
                  Drag the numbered handles or select a handle to set a
                  position. Published rental options follow this order.
                  {!autoSaveRoomOrder &&
                    " Save the listing to apply the order."}
                </p>
              </div>
              <Button
                variant="outline"
                disabled={saving}
                onClick={() =>
                  setField("rentalOptions", [
                    ...form.rentalOptions,
                    emptyOption(crypto.randomUUID()),
                  ])
                }
              >
                <Plus aria-hidden="true" /> Add rental option
              </Button>
            </div>
            {form.rentalOptions.map((option, index) => (
              <div
                className="admin-rental-option-card"
                key={option.editorKey}
                data-room-order-key={option.editorKey}
                data-dragging={
                  option.editorKey === reorder.draggedId ? true : undefined
                }
                data-drop={
                  option.editorKey === reorder.dropTarget
                    ? index < draggedIndex
                      ? "above"
                      : "below"
                    : undefined
                }
              >
                <div>
                  {form.rentalOptions.length > 1 && (
                    <Dialog
                      open={editingRoomPosition === option.editorKey}
                      onOpenChange={(open) =>
                        setEditingRoomPosition(open ? option.editorKey : null)
                      }
                    >
                      <DialogTrigger
                        render={
                          <button
                            type="button"
                            className="admin-listing-order-handle"
                            aria-label={`Change position for ${option.title || "rental option"}, currently ${index + 1}`}
                            disabled={!canReorderRooms}
                            onPointerDown={(event) =>
                              reorder.startDrag(event, option.editorKey)
                            }
                            onClickCapture={reorder.preventDragClick}
                          />
                        }
                      >
                        <GripVertical aria-hidden="true" /> {index + 1}
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>
                            Move {option.title || `rental option ${index + 1}`}
                          </DialogTitle>
                          <DialogDescription>
                            Choose a position from 1 to{" "}
                            {form.rentalOptions.length}.
                          </DialogDescription>
                        </DialogHeader>
                        <form
                          className="admin-listing-order-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const position = Number(
                              new FormData(event.currentTarget).get("position"),
                            );
                            moveRoom(option.editorKey, position - 1);
                            setEditingRoomPosition(null);
                          }}
                        >
                          <label htmlFor={`room-position-${option.editorKey}`}>
                            Position
                            <Input
                              id={`room-position-${option.editorKey}`}
                              type="number"
                              name="position"
                              min={1}
                              max={form.rentalOptions.length}
                              defaultValue={index + 1}
                              required
                            />
                          </label>
                          <Button type="submit" disabled={!canReorderRooms}>
                            Move rental option
                          </Button>
                        </form>
                      </DialogContent>
                    </Dialog>
                  )}
                  <strong>
                    Rental option {String(index + 1).padStart(2, "0")}
                  </strong>
                  <span>{option.status}</span>
                  {form.rentalOptions.length > 1 && (
                    <Button
                      variant="outline"
                      disabled={saving}
                      aria-label={`Remove rental option ${index + 1}`}
                      onClick={() =>
                        setField(
                          "rentalOptions",
                          form.rentalOptions.filter(
                            (_, optionIndex) => optionIndex !== index,
                          ),
                        )
                      }
                    >
                      <Trash2 aria-hidden="true" /> Remove
                    </Button>
                  )}
                </div>
                <div className="admin-form-grid">
                  <div>
                    <Label htmlFor={`room-name-${index}`}>Display name</Label>
                    <Input
                      id={`room-name-${index}`}
                      value={option.title}
                      onChange={(event) => {
                        const title = event.target.value;
                        setOption(index, "title", title);
                        if (!option.id) {
                          setOption(index, "slug", slugify(title));
                        }
                      }}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`room-code-${index}`}>Internal code</Label>
                    <Input
                      id={`room-code-${index}`}
                      value={option.internalCode ?? ""}
                      onChange={(event) =>
                        setOption(index, "internalCode", event.target.value)
                      }
                      placeholder="e.g. Room A"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`room-variant-${index}`}>Variant</Label>
                    <Input
                      id={`room-variant-${index}`}
                      value={option.variant ?? ""}
                      onChange={(event) =>
                        setOption(index, "variant", event.target.value)
                      }
                      placeholder="e.g. Cosmo or Balcony"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`room-type-${index}`}>Room type</Label>
                    <select
                      id={`room-type-${index}`}
                      value={option.roomType}
                      onChange={(event) =>
                        setOption(
                          index,
                          "roomType",
                          event.target.value as RentalOptionInput["roomType"],
                        )
                      }
                    >
                      <option value="master_bedroom">
                        Master Suite Bedroom
                      </option>
                      <option value="medium_bedroom">Medium Bedroom</option>
                      <option value="single_bedroom">Single Bedroom</option>
                      <option value="small_room">Small Room</option>
                      <option value="soho_studio">Soho / Studio</option>
                      <option value="whole_unit">Whole Unit</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor={`availability-${index}`}>
                      Availability
                    </Label>
                    <select
                      id={`availability-${index}`}
                      value={option.availability}
                      onChange={(event) =>
                        setOption(
                          index,
                          "availability",
                          event.target
                            .value as RentalOptionInput["availability"],
                        )
                      }
                    >
                      <option value="available">Available</option>
                      <option value="reserved">Reserved</option>
                      <option value="occupied">Occupied</option>
                      <option value="unavailable">Unavailable</option>
                      <option value="coming_soon">Coming soon</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor={`rent-min-${index}`}>Rent from (RM)</Label>
                    <Input
                      id={`rent-min-${index}`}
                      type="number"
                      min="0"
                      value={option.priceMin}
                      onChange={(event) =>
                        setOption(index, "priceMin", Number(event.target.value))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor={`rent-max-${index}`}>Rent to (RM)</Label>
                    <Input
                      id={`rent-max-${index}`}
                      type="number"
                      min="0"
                      value={option.priceMax ?? ""}
                      onChange={(event) =>
                        setOption(
                          index,
                          "priceMax",
                          event.target.value
                            ? Number(event.target.value)
                            : null,
                        )
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor={`bedrooms-${index}`}>Bedrooms</Label>
                    <Input
                      id={`bedrooms-${index}`}
                      type="number"
                      min="0"
                      step="0.5"
                      value={option.bedrooms}
                      onChange={(event) =>
                        setOption(index, "bedrooms", Number(event.target.value))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor={`bathrooms-${index}`}>Bathrooms</Label>
                    <Input
                      id={`bathrooms-${index}`}
                      type="number"
                      min="0"
                      step="0.5"
                      value={option.bathrooms}
                      onChange={(event) =>
                        setOption(
                          index,
                          "bathrooms",
                          Number(event.target.value),
                        )
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor={`bathroom-type-${index}`}>
                      Bathroom type
                    </Label>
                    <select
                      id={`bathroom-type-${index}`}
                      value={option.bathroomType}
                      onChange={(event) =>
                        setOption(
                          index,
                          "bathroomType",
                          event.target
                            .value as RentalOptionInput["bathroomType"],
                        )
                      }
                    >
                      <option value="private">Private</option>
                      <option value="shared">Shared</option>
                      <option value="unspecified">Unspecified</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor={`area-sqft-${index}`}>Size (sq. ft.)</Label>
                    <Input
                      id={`area-sqft-${index}`}
                      type="number"
                      min="1"
                      value={option.areaSqft ?? ""}
                      onChange={(event) =>
                        setOption(
                          index,
                          "areaSqft",
                          event.target.value
                            ? Number(event.target.value)
                            : null,
                        )
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor={`bed-type-${index}`}>Bed type</Label>
                    <Input
                      id={`bed-type-${index}`}
                      value={option.bedType ?? ""}
                      onChange={(event) =>
                        setOption(index, "bedType", event.target.value)
                      }
                      placeholder="Queen, single, super single"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`quantity-${index}`}>
                      Quantity available
                    </Label>
                    <Input
                      id={`quantity-${index}`}
                      type="number"
                      min="0"
                      value={option.quantityAvailable}
                      onChange={(event) =>
                        setOption(
                          index,
                          "quantityAvailable",
                          Number(event.target.value),
                        )
                      }
                    />
                  </div>
                  <label className="admin-switch-row">
                    <input
                      type="checkbox"
                      checked={option.furnished}
                      onChange={(event) =>
                        setOption(index, "furnished", event.target.checked)
                      }
                    />
                    <span>Fully furnished</span>
                  </label>
                  <div className="admin-form-full">
                    <Label htmlFor={`price-note-${index}`}>Price note</Label>
                    <Input
                      id={`price-note-${index}`}
                      value={option.priceNote ?? ""}
                      onChange={(event) =>
                        setOption(index, "priceNote", event.target.value)
                      }
                      placeholder="Optional context for renters"
                    />
                  </div>
                  <div className="admin-form-full">
                    <Label htmlFor={`room-description-${index}`}>
                      Description
                    </Label>
                    <Textarea
                      id={`room-description-${index}`}
                      rows={3}
                      value={option.description}
                      onChange={(event) =>
                        setOption(index, "description", event.target.value)
                      }
                    />
                  </div>
                  {option.id ? (
                    <AdminListingImages owner="room" ownerId={option.id} />
                  ) : (
                    <div className="admin-form-full admin-listing-images">
                      <strong>Room images</strong>
                      <p>
                        Save the listing to upload up to {ROOM_IMAGE_LIMIT}{" "}
                        photos for this room.
                      </p>
                    </div>
                  )}
                  <div className="admin-form-full admin-tour-field">
                    <Label htmlFor={`tour-url-${index}`}>360° tour link</Label>
                    <Input
                      id={`tour-url-${index}`}
                      type="url"
                      value={option.virtualTourUrl ?? ""}
                      placeholder="Paste a Google Drive file link or video URL"
                      aria-describedby={`tour-help-${index}`}
                      aria-invalid={
                        !virtualTourUrlSchema.safeParse(
                          option.virtualTourUrl?.trim(),
                        ).success
                      }
                      onChange={(event) =>
                        setOption(index, "virtualTourUrl", event.target.value)
                      }
                    />
                    <p id={`tour-help-${index}`}>
                      Use a 360° equirectangular MP4 or WebM. For Google Drive,
                      share the video file as Anyone with the link (Viewer) and
                      keep downloads enabled. Hosted video URLs must allow
                      cross-origin playback. Leave blank to hide the tour.
                    </p>
                    {!virtualTourUrlSchema.safeParse(
                      option.virtualTourUrl?.trim(),
                    ).success && (
                      <p className="admin-tour-error" role="alert">
                        Enter a Google Drive file link or a hosted video URL.
                      </p>
                    )}
                    {option.virtualTourUrl?.trim() && (
                      <div className="admin-tour-actions">
                        {virtualTourUrlSchema.safeParse(
                          option.virtualTourUrl.trim(),
                        ).success && (
                          <Listing360Tour
                            source={
                              parseDriveTour(option.virtualTourUrl.trim())
                                ? `/api/admin/tour-preview?${new URLSearchParams({ source: option.virtualTourUrl.trim() })}`
                                : option.virtualTourUrl.trim()
                            }
                            title={option.title || `Rental option ${index + 1}`}
                          />
                        )}
                        <Button
                          variant="outline"
                          onClick={() => setOption(index, "virtualTourUrl", "")}
                        >
                          <Trash2 aria-hidden="true" /> Remove tour
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <div className="admin-editor-heading">
              <div>
                <span>Step 4 of 5</span>
                <h2>Listing information</h2>
                <p>
                  Customize the highlights, rental terms, house rules and
                  move-in steps for this property.
                </p>
              </div>
            </div>
            {informationError && (
              <p className="admin-form-error" role="alert">
                {informationError}
              </p>
            )}
            <AdminListingInformation
              value={form}
              onChange={(update) => {
                setInformationError("");
                setForm((current) => ({ ...current, ...update }));
              }}
            />
          </>
        )}

        {step === 4 && (
          <>
            <div className="admin-editor-heading">
              <div>
                <span>Step 5 of 5</span>
                <h2>Property media</h2>
                <p>Upload and manage photos for this property.</p>
              </div>
            </div>
            {form.id ? (
              <AdminListingImages owner="property" ownerId={form.id} />
            ) : (
              <div className="admin-location-placeholder">
                Save the new property first, then return here to upload images.
              </div>
            )}
          </>
        )}

        <div className="admin-step-actions">
          <Button
            variant="outline"
            disabled={step === 0}
            onClick={() => setStep((current) => Math.max(0, current - 1))}
          >
            <ArrowLeft aria-hidden="true" /> Previous
          </Button>
          {step < steps.length - 1 ? (
            <Button
              className="admin-primary-button"
              onClick={() =>
                setStep((current) => Math.min(steps.length - 1, current + 1))
              }
            >
              Continue <ArrowRight aria-hidden="true" />
            </Button>
          ) : (
            <Button
              className="admin-primary-button"
              onClick={() => save(form.status)}
              disabled={saving}
            >
              <Save aria-hidden="true" /> Save listing
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
