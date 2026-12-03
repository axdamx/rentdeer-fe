import { notFound } from "next/navigation";
import Listing360Tour from "@/components/listing-360-tour";
import ListingWhatsappLink from "@/components/listing-whatsapp-link";
import Link from "@/components/navigation-link";
import PropertyGallery from "@/components/property-gallery";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import { parseDriveTour } from "@/lib/drive-tour";
import { roomTypeLabel } from "@/lib/properties";
import { getPropertyBySlug } from "@/lib/property-repository";
import { ROOM_IMAGE_LIMIT } from "@/lib/room-images";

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

export default async function RentalUnitPage({
  params,
}: {
  params: Promise<{ slug: string; unitSlug: string }>;
}) {
  const { slug, unitSlug } = await params;
  const property = await getPropertyBySlug(slug);
  const unit = property?.units.find((item) => item.slug === unitSlug);

  if (!property || !unit) {
    notFound();
  }
  const whatsappAction = (
    <ListingWhatsappLink
      className="rd-yellow-button"
      listingPath={`/properties/${property.slug}/units/${unit.slug}`}
      propertyTitle={property.title}
      unitTitle={unit.title}
    />
  );
  const tourSource = unit.virtualTour?.source;
  const videoSource =
    tourSource && parseDriveTour(tourSource)
      ? `/api/properties/${encodeURIComponent(property.slug)}/units/${encodeURIComponent(unit.slug)}/tour`
      : tourSource;

  return (
    <main className="property-detail-page unit-detail-page">
      <section className="detail-top-shell">
        <SiteHeader active="properties" tone="dark" />
        <div className="detail-breadcrumb">
          <Link href="/properties">Properties</Link>
          <span>/</span>
          <Link href={`/properties/${property.slug}`}>{property.title}</Link>
          <span>/</span>
          <span>{unit.title}</span>
        </div>

        <section className="detail-hero content-section">
          <PropertyGallery
            className="detail-image"
            images={
              unit.gallery?.length
                ? unit.gallery
                : [...new Set([unit.image, ...property.gallery])].slice(
                    0,
                    ROOM_IMAGE_LIMIT,
                  )
            }
            alt={unit.title}
            label={roomTypeLabel(unit.roomType)}
            priority
            repeatImages={false}
          />
          <div className="detail-copy">
            <span className="property-location">
              {roomTypeLabel(unit.roomType)} · {property.city}
            </span>
            <h1>{unit.title}</h1>
            <p>{unit.description}</p>
            <div className="detail-price">
              <span>Monthly rent</span>
              <strong>
                RM{unit.monthlyRent.toLocaleString()}
                {unit.maximumRent && unit.maximumRent !== unit.monthlyRent
                  ? ` - RM${unit.maximumRent.toLocaleString()}`
                  : ""}{" "}
                / month
              </strong>
              <small>
                {unit.available
                  ? "Available to enquire"
                  : "Currently rented — ask about similar options"}
              </small>
            </div>
            <div className="unit-detail-actions">
              {whatsappAction}
              {videoSource && (
                <Listing360Tour
                  contactAction={whatsappAction}
                  source={videoSource}
                  isDemo={unit.virtualTour?.isDemo}
                  title={unit.title}
                />
              )}
            </div>
          </div>
        </section>
      </section>

      <section className="detail-content content-section">
        <div className="detail-specs">
          <div>
            <span>Bedrooms</span>
            <strong>{unit.bedrooms}</strong>
          </div>
          <div>
            <span>Toilets</span>
            <strong>{unit.toilets}</strong>
          </div>
          <div>
            <span>Property size</span>
            <strong>{unit.area}</strong>
          </div>
          <div>
            <span>Furnished</span>
            <strong>{unit.furnished ? "Yes" : "No"}</strong>
          </div>
        </div>
        <div className="detail-lower">
          <div>
            <span className="rd-script-label">About this unit</span>
            <h2>A clearer view before you decide.</h2>
            <p>
              {unit.description} This unit is part of{" "}
              <Link
                className="inline-link"
                href={`/properties/${property.slug}`}
              >
                {property.title}
              </Link>
              , a RentDeer-managed residence with shared facilities and support.
            </p>
          </div>
          <div className="detail-feature-box">
            <span className="rd-script-label">Shared with this property</span>
            {property.facilities.map((facility) => (
              <div key={facility}>
                <span className="detail-check">✓</span>
                {facility}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="unit-detail-info-grid rd-detail-green-section content-section">
        <div className="detail-panel">
          <span className="rd-script-label">Rental checklist</span>
          <h2>What to expect next.</h2>
          <div className="detail-bullet-list">
            <div>
              <span className="detail-check">✓</span>
              <span>Viewing can be arranged with the RentDeer team</span>
            </div>
            <div>
              <span className="detail-check">✓</span>
              <span>
                <strong>Deposit required</strong> upon booking confirmation
              </span>
            </div>
            <div>
              <span className="detail-check">✓</span>
              <span>
                Minimum rental period: <strong>6 months</strong>
              </span>
            </div>
            <div>
              <span className="detail-check">✓</span>
              <span>Review terms before signing</span>
            </div>
          </div>
        </div>
        <div className="detail-panel">
          <span className="rd-script-label">Part of the residence</span>
          <h2>See the other options.</h2>
          <p>
            Compare this unit with the other rooms and homes available at{" "}
            {property.title}.
          </p>
          <Link
            className="button button-secondary"
            href={`/properties/${property.slug}`}
          >
            View All Units <ArrowIcon />
          </Link>
        </div>
      </section>

      <section className="rd-page-cta-section">
        <div className="about-cta detail-cta">
          <div>
            <span className="rd-script-label">Ready to ask?</span>
            <h2>Make this unit your next step.</h2>
            <p>
              Share your preferred move-in date on WhatsApp and the RentDeer
              team will help you arrange a viewing.
            </p>
          </div>
          {whatsappAction}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
