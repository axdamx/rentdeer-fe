"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  GripVertical,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  type FormEvent,
  type PointerEvent,
  useDeferredValue,
  useRef,
  useState,
} from "react";
import AdminPageHeader from "@/components/admin/admin-page-header";
import Link from "@/components/navigation-link";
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
import { withAdminFeedback } from "@/lib/admin-feedback";
import { apiRequest } from "@/lib/api-client";
import type { Property } from "@/lib/properties";
import { queryKeys } from "@/lib/query-keys";

const pageSize = 25;

type ListingMove = { id: string; position: number; expectedTargetId?: string };
type ListingDrag = {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  active: boolean;
};

function listingAtPointer(event: PointerEvent<HTMLButtonElement>) {
  return document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLTableRowElement>("tr[data-listing-id]")?.dataset.listingId;
}

export default function AdminListingsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [editingPosition, setEditingPosition] = useState<string | null>(null);
  const drag = useRef<ListingDrag | null>(null);
  const suppressHandleClick = useRef(false);
  const deferredSearch = useDeferredValue(search);
  const filters = { query: deferredSearch, status, page };
  const propertiesQuery = useQuery({
    queryKey: queryKeys.admin.properties(filters),
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        status,
      });
      if (deferredSearch) params.set("query", deferredSearch);
      return withAdminFeedback(
        () =>
          apiRequest<{ data: Property[]; total: number; page: number }>(
            `/api/admin/properties?${params}`,
          ),
        { loadingMessage: "Loading property listings..." },
      );
    },
    retry: false,
  });
  const properties = propertiesQuery.data?.data ?? [];
  const total = propertiesQuery.data?.total ?? 0;
  const currentPage = propertiesQuery.data?.page ?? page;
  const firstPosition = (currentPage - 1) * pageSize + 1;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const filtered = Boolean(
    search.trim() || deferredSearch.trim() || status !== "all",
  );
  const moveMutation = useMutation({
    mutationFn: (move: ListingMove) =>
      withAdminFeedback(
        () =>
          apiRequest("/api/admin/properties/reorder", {
            method: "PATCH",
            body: JSON.stringify(move),
          }),
        {
          loadingMessage: "Saving listing order...",
          successMessage: "Listing order saved.",
        },
      ),
    onSuccess: () => {
      setEditingPosition(null);
      return queryClient.invalidateQueries({
        queryKey: queryKeys.properties.all,
      });
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["admin", "properties"] }),
  });
  const canReorder =
    !filtered && !propertiesQuery.isFetching && !moveMutation.isPending;
  const draggedIndex = properties.findIndex((item) => item.id === draggedId);

  const clearDrag = () => {
    drag.current = null;
    setDraggedId(null);
    setDropTarget(null);
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (!canReorder || !event.isPrimary || event.button !== 0) return;
    suppressHandleClick.current = false;
    drag.current = {
      id,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      active: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    if (!start.active) {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6)
        return;
      start.active = true;
      suppressHandleClick.current = true;
      setDraggedId(start.id);
    }
    const id = listingAtPointer(event);
    setDropTarget(id && id !== start.id ? id : null);
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const id = start.active ? listingAtPointer(event) : undefined;
    clearDrag();
    if (!canReorder || !id || id === start.id) return;
    const targetIndex = properties.findIndex((item) => item.id === id);
    if (targetIndex >= 0) {
      moveMutation.mutate({
        id: start.id,
        position: firstPosition + targetIndex,
        expectedTargetId: id,
      });
    }
  };

  const submitPosition = (
    event: FormEvent<HTMLFormElement>,
    id: string,
    currentPosition: number,
  ) => {
    event.preventDefault();
    const position = Number(new FormData(event.currentTarget).get("position"));
    if (position === currentPosition) {
      setEditingPosition(null);
    } else if (canReorder) {
      moveMutation.mutate({ id, position });
    }
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Inventory"
        title="Property listings"
        description="Create properties, manage rental options and control listing availability."
        actions={
          <Button
            className="admin-primary-button"
            nativeButton={false}
            render={<Link href="/admin/listings/new" />}
          >
            <Plus aria-hidden="true" /> Add new listing
          </Button>
        }
      />

      <section className="admin-panel admin-listings-panel">
        <div className="admin-listing-filters">
          <div>
            <Search aria-hidden="true" />
            <input
              placeholder="Search properties..."
              aria-label="Search listings"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            aria-label="Filter listing status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
          <Button variant="outline">
            <SlidersHorizontal aria-hidden="true" /> More filters
          </Button>
        </div>
        <p className="admin-listing-order-hint">
          {filtered
            ? "Clear the filters to reorder listings."
            : "Drag a row handle or select it to set a position. Published properties follow this order on the website."}
        </p>

        <div className="admin-table-wrap">
          <table className="admin-table admin-listings-table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th>Property</th>
                <th>Location</th>
                <th>Rental options</th>
                <th>From</th>
                <th>Status</th>
                <th>Updated</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {propertiesQuery.isPending && (
                <tr>
                  <td colSpan={8}>Loading listings...</td>
                </tr>
              )}
              {propertiesQuery.isError && (
                <tr>
                  <td colSpan={8}>Unable to load listings.</td>
                </tr>
              )}
              {properties.map((property, index) => {
                const id = property.id;
                const position = firstPosition + index;
                const isDropTarget = id === dropTarget;
                const available = property.units.filter(
                  (unit) => unit.available,
                ).length;
                const minimumRent = Math.min(
                  ...property.units.map((unit) => unit.monthlyRent),
                );

                return (
                  <tr
                    key={property.slug}
                    data-listing-id={id}
                    data-dragging={id === draggedId || undefined}
                    data-drop={
                      isDropTarget
                        ? index < draggedIndex
                          ? "above"
                          : "below"
                        : undefined
                    }
                  >
                    <td>
                      {!filtered && id && (
                        <Dialog
                          open={editingPosition === id}
                          onOpenChange={(open) =>
                            setEditingPosition(open ? id : null)
                          }
                        >
                          <DialogTrigger
                            render={
                              <button
                                type="button"
                                className="admin-listing-order-handle"
                                aria-label={`Change position for ${property.title}, currently ${position}`}
                                disabled={!canReorder}
                                onPointerDown={(event) => startDrag(event, id)}
                                onPointerMove={moveDrag}
                                onPointerUp={finishDrag}
                                onPointerCancel={clearDrag}
                                onLostPointerCapture={clearDrag}
                                onClickCapture={(event) => {
                                  if (
                                    suppressHandleClick.current &&
                                    event.detail > 0
                                  ) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                  }
                                }}
                              />
                            }
                          >
                            <GripVertical aria-hidden="true" /> {position}
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Move {property.title}</DialogTitle>
                              <DialogDescription>
                                Choose a position from 1 to {total}.
                              </DialogDescription>
                            </DialogHeader>
                            <form
                              className="admin-listing-order-form"
                              onSubmit={(event) =>
                                submitPosition(event, id, position)
                              }
                            >
                              <label htmlFor={`listing-position-${id}`}>
                                Position
                                <Input
                                  id={`listing-position-${id}`}
                                  type="number"
                                  name="position"
                                  min={1}
                                  max={total}
                                  defaultValue={position}
                                  required
                                />
                              </label>
                              <Button type="submit" disabled={!canReorder}>
                                Move listing
                              </Button>
                            </form>
                          </DialogContent>
                        </Dialog>
                      )}
                    </td>
                    <td>
                      <strong>{property.title}</strong>
                      <span>{property.propertyType}</span>
                    </td>
                    <td>{property.location}</td>
                    <td>
                      {available} available / {property.units.length} total
                    </td>
                    <td>
                      {Number.isFinite(minimumRent)
                        ? `RM${minimumRent.toLocaleString()}`
                        : "—"}
                    </td>
                    <td>
                      <span
                        className={`admin-status admin-status-${property.status ?? "published"}`}
                      >
                        {(property.status ?? "published").replace("_", " ")}
                      </span>
                    </td>
                    <td>
                      {property.updatedAt
                        ? new Intl.DateTimeFormat("en-MY", {
                            dateStyle: "medium",
                          }).format(new Date(property.updatedAt))
                        : "—"}
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <Link
                          href={`/properties/${property.slug}`}
                          target="_blank"
                          aria-label={`Preview ${property.title}`}
                        >
                          <Eye aria-hidden="true" />
                        </Link>
                        <Link
                          href={`/admin/listings/${property.slug}`}
                          aria-label={`Edit ${property.title}`}
                        >
                          <MoreHorizontal aria-hidden="true" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="admin-table-footer">
          <span>
            Showing{" "}
            {properties.length
              ? `${firstPosition}–${firstPosition + properties.length - 1}`
              : 0}{" "}
            of {total} properties
          </span>
          <div>
            <button
              type="button"
              disabled={
                currentPage <= 1 ||
                propertiesQuery.isFetching ||
                moveMutation.isPending
              }
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>
            <button type="button" className="is-active">
              {currentPage}
            </button>
            <button
              type="button"
              disabled={
                currentPage >= lastPage ||
                propertiesQuery.isFetching ||
                moveMutation.isPending
              }
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
