"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import Image from "next/image";
import { useRef, useSyncExternalStore } from "react";

const pinnedSectionQuery = "(min-width: 901px) and (min-height: 680px)";
const sideImageSizes =
  "(max-width: 700px) 32vw, (max-width: 1480px) 18vw, 264px";
const centerImageSizes =
  "(max-width: 700px) 36vw, (max-width: 1480px) 20vw, 288px";

function subscribeToLayout(onChange: () => void) {
  const media = window.matchMedia(pinnedSectionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const isWideLayout = () => window.matchMedia(pinnedSectionQuery).matches;
const isWideLayoutOnServer = () => false;

const values = [
  [
    "Transparency",
    "Clear listings, honest conversations, and no unnecessary surprises.",
  ],
  [
    "Community",
    "Better homes start with better relationships between tenants and owners.",
  ],
  [
    "Simplicity",
    "Every step should be easy to understand, from search to signing.",
  ],
  [
    "Empowerment",
    "Useful information helps every renter and property partner decide with confidence.",
  ],
];

function CheckIcon() {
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
      <path d="m5 12 4.5 4.5L19 7" />
    </svg>
  );
}

export default function AboutParallaxIntro() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const pinWholeSection = useSyncExternalStore(
    subscribeToLayout,
    isWideLayout,
    isWideLayoutOnServer,
  );
  const { scrollYProgress } = useScroll({
    target: pinWholeSection ? sectionRef : galleryRef,
    offset: ["start start", "end end"],
  });
  const firstColumnY = useTransform(scrollYProgress, [0, 1], [54, -158]);
  const secondColumnY = useTransform(scrollYProgress, [0, 1], [-121, 70]);
  const thirdColumnY = useTransform(scrollYProgress, [0, 1], [94, -120]);

  return (
    <section className="about-story-section" id="story">
      <div className="about-story-motion" ref={sectionRef}>
        <div className="about-story-inner">
          <div className="about-bento-scroll" ref={galleryRef}>
            <div className="about-bento-stage">
              <div className="about-bento">
                <div className="about-bento-grid">
                  <motion.div
                    className="about-bento-column about-bento-column-one"
                    style={{ y: reduceMotion ? 0 : firstColumnY }}
                  >
                    <div className="about-bento-tile about-bento-short">
                      <Image
                        src="/estatein/property-campus.png"
                        alt="RentDeer team gathering"
                        fill
                        sizes={sideImageSizes}
                      />
                    </div>
                    <div className="about-bento-tile about-bento-tall">
                      <Image
                        src="/estatein/property-villa.png"
                        alt="RentDeer community event"
                        fill
                        sizes={sideImageSizes}
                      />
                    </div>
                    <div className="about-bento-tile about-bento-medium">
                      <Image
                        src="/estatein/property-tower.png"
                        alt="RentDeer neighbourhood"
                        fill
                        sizes={sideImageSizes}
                      />
                    </div>
                  </motion.div>

                  <motion.div
                    className="about-bento-column about-bento-column-two"
                    style={{ y: reduceMotion ? 0 : secondColumnY }}
                  >
                    <div className="about-bento-tile about-bento-medium">
                      <Image
                        src="/estatein/property-tower.png"
                        alt="A welcoming RentDeer home"
                        fill
                        sizes={centerImageSizes}
                      />
                    </div>
                    <div className="about-bento-tile about-bento-tall">
                      <Image
                        src="/estatein/property-campus.png"
                        alt="RentDeer team members at work"
                        fill
                        sizes={centerImageSizes}
                      />
                    </div>
                    <div className="about-bento-tile about-bento-short">
                      <Image
                        src="/estatein/property-villa.png"
                        alt="A comfortable rental living space"
                        fill
                        sizes={centerImageSizes}
                      />
                    </div>
                  </motion.div>

                  <motion.div
                    className="about-bento-column about-bento-column-three"
                    style={{ y: reduceMotion ? 0 : thirdColumnY }}
                  >
                    <div className="about-bento-tile about-bento-short">
                      <Image
                        src="/estatein/property-villa.png"
                        alt="RentDeer team celebration"
                        fill
                        sizes={sideImageSizes}
                      />
                    </div>
                    <div className="about-bento-tile about-bento-medium">
                      <Image
                        src="/estatein/property-campus.png"
                        alt="RentDeer community members"
                        fill
                        sizes={sideImageSizes}
                      />
                    </div>
                    <div className="about-bento-tile about-bento-tall">
                      <Image
                        src="/estatein/property-tower.png"
                        alt="RentDeer managed property"
                        fill
                        sizes={sideImageSizes}
                      />
                    </div>
                  </motion.div>
                </div>
                <span className="about-bento-fade about-bento-fade-top" />
                <span className="about-bento-fade about-bento-fade-bottom" />
              </div>
            </div>
          </div>

          <div className="about-intro-copy">
            <span className="rd-script-label">Behind RentDeer</span>
            <h2>
              Comfortable, quality living should be accessible to everyone.
            </h2>
            <p>
              In the heart of Damansara, during the difficult days of the
              COVID-19 pandemic, RentDeer Sdn Bhd was founded with a simple but
              meaningful purpose. A group of real estate agents came together
              with a shared belief: that comfortable, quality living should be
              accessible to everyone, no matter their budget.
            </p>
          </div>
        </div>
      </div>
      <div className="about-story-details">
        <div className="about-story-details-copy">
          <p>
            Through our work with both renters and landlords, we saw firsthand
            the challenges they faced. Many renters struggled to find clean,
            affordable rooms they could trust. At the same time, landlords were
            dealing with property maintenance issues, unreliable tenants, and a
            lack of dependable management support.
          </p>
          <p>
            RentDeer was created to bridge this gap. We aim to provide renters
            with well-managed, ready-to-move-in homes, while giving landlords a
            reliable and transparent team to help care for their properties. At
            the heart of RentDeer is a sincere commitment to make renting
            easier, fairer, and more worry-free for everyone involved.
          </p>
        </div>
        <div className="about-points">
          {values.map(([title, text]) => (
            <div className="about-point" key={title}>
              <span className="about-point-icon">
                <CheckIcon />
              </span>
              <div>
                <strong>{title}</strong>
                <span>{text}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
