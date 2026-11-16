"use client";

import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type TeamMember = {
  id: string;
  name: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
};

type AnimatedTeamShowcaseProps = {
  eyebrow?: string;
  heading?: string;
  description?: string;
  members: TeamMember[];
};

const BIO_PREVIEW_LENGTH = 260;
const AUTO_ROTATE_INTERVAL_MS = 3000;

export default function AnimatedTeamShowcase(props: AnimatedTeamShowcaseProps) {
  return (
    <>
      <DesktopTeamShowcase {...props} />
      <MobileTeamShowcase {...props} />
    </>
  );
}

function DesktopTeamShowcase({
  eyebrow = "Meet The Team",
  heading = "Behind The Vision",
  description = "With a focus on better living and smarter property solutions, our team continues to shape RentDeer's journey and the future of rental living.",
  members,
}: AnimatedTeamShowcaseProps) {
  const [activeState, setActiveState] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const activeMemberIndex = activeState - 1;
  const activeMember = members[activeMemberIndex];
  const stateKeys = ["overview", ...members.map((member) => member.id)];
  const hasLongBio = (activeMember?.description.length ?? 0) > 200;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !members.length) return;
    const observer = new IntersectionObserver(([entry]) => {
      setIsInView(entry.isIntersecting);
      if (!entry.isIntersecting) setBioOpen(false);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [members.length]);

  useEffect(() => {
    if (
      reduceMotion ||
      isHovered ||
      hasFocus ||
      bioOpen ||
      !isInView ||
      members.length < 1
    )
      return;
    const interval = window.setInterval(() => {
      if (!document.hidden)
        setActiveState((current) => (current + 1) % (members.length + 1));
    }, AUTO_ROTATE_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [isHovered, hasFocus, bioOpen, isInView, members.length, reduceMotion]);

  if (!members.length) return null;

  return (
    <div
      className="team-showcase"
      ref={stageRef}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setIsHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setIsHovered(false);
      }}
      onFocusCapture={() => setHasFocus(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setHasFocus(false);
      }}
    >
      <div className="team-showcase-intro">
        <span>{eyebrow}</span>
        <h2>{heading}</h2>
        <p>{description}</p>
      </div>
      <div
        className={`team-showcase-stage team-count-${members.length} ${activeState === 0 ? "is-overview" : "is-profile"}`}
      >
        {members.map((member, index) => {
          const isActive = index === activeMemberIndex;
          const isInactive = activeState > 0 && !isActive;
          return (
            <motion.button
              type="button"
              className={`team-person team-person-${index + 1}${isActive ? " is-active" : ""}${isInactive ? " is-inactive" : ""}`}
              key={member.id}
              layout={!reduceMotion}
              onClick={() => setActiveState(index + 1)}
              aria-label={`Show ${member.name}'s profile`}
              aria-pressed={isActive}
              transition={{
                duration: reduceMotion ? 0 : 0.42,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <span className="team-person-image">
                <Image
                  src={member.image}
                  alt={member.imageAlt}
                  fill
                  sizes="(max-width: 900px) 42vw, 32vw"
                />
              </span>
              <span className="team-person-label">
                <strong>{member.title}</strong>
                <small>{member.name}</small>
              </span>
            </motion.button>
          );
        })}
        <AnimatePresence mode="wait">
          {activeMember && (
            <motion.div
              className="team-active-description"
              key={activeMember.id}
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: reduceMotion ? 0 : 0.3 }}
            >
              <strong>{activeMember.title}</strong>
              <h3>{activeMember.name}</h3>
              <p>
                {hasLongBio
                  ? `${activeMember.description
                      .slice(0, 200)
                      .replace(/\s+\S*$/, "")
                      .trimEnd()}…`
                  : activeMember.description}
              </p>
              {hasLongBio && (
                <button
                  type="button"
                  className="team-bio-read-more"
                  onClick={() => setBioOpen(true)}
                >
                  Read full bio
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="team-state-indicator" aria-hidden="true">
        {stateKeys.map((key, index) => (
          <span
            className={activeState === index ? "is-active" : ""}
            key={key}
          />
        ))}
      </div>
      <Dialog open={bioOpen} onOpenChange={setBioOpen}>
        <DialogContent className="team-bio-dialog">
          <DialogHeader>
            <DialogTitle>{activeMember?.name}</DialogTitle>
            <DialogDescription>{activeMember?.description}</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MobileTeamShowcase({
  eyebrow = "Meet The Team",
  heading = "Behind The Vision",
  description = "With a focus on better living and smarter property solutions, our team continues to shape RentDeer's journey and the future of rental living.",
  members,
}: AnimatedTeamShowcaseProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const sectionRef = useRef<HTMLElement>(null);
  const profileId = useId();
  const bioId = useId();
  const reduceMotion = useReducedMotion();
  const activeIndex = members.length ? selectedIndex % members.length : 0;
  const member = members[activeIndex];
  const hasLongBio = (member?.description.length ?? 0) > BIO_PREVIEW_LENGTH;
  const preview = hasLongBio
    ? `${member.description
        .slice(0, BIO_PREVIEW_LENGTH)
        .replace(/\s+\S*$/, "")
        .trimEnd()}…`
    : (member?.description ?? "");
  const canRotate =
    isPlaying &&
    !reduceMotion &&
    !isHovered &&
    !hasFocus &&
    !isExpanded &&
    isInView &&
    isPageVisible;

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !members.length) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting && entry.intersectionRatio >= 0.2);
      },
      { threshold: 0.2 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [members.length]);

  useEffect(() => {
    const updateVisibility = () => setIsPageVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () =>
      document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    if (!canRotate || members.length < 2) return;
    const timeout = window.setTimeout(() => {
      setSelectedIndex((activeIndex + 1) % members.length);
    }, AUTO_ROTATE_INTERVAL_MS);
    return () => window.clearTimeout(timeout);
  }, [canRotate, members.length, activeIndex]);

  if (!member) return null;

  const selectMember = (index: number) => {
    setSelectedIndex((index + members.length) % members.length);
    setIsExpanded(false);
    // Keep a deliberately selected profile still until the visitor presses play.
    setIsPlaying(false);
  };

  return (
    <section
      className="team-mobile-showcase"
      aria-label={eyebrow}
      aria-roledescription="carousel"
      ref={sectionRef}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setIsHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setIsHovered(false);
      }}
      onFocusCapture={() => setHasFocus(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setHasFocus(false);
      }}
    >
      <div className="team-mobile-showcase-intro">
        <div>
          <span className="team-mobile-showcase-eyebrow">{eyebrow}</span>
          <h2>{heading}</h2>
        </div>
        <p>{description}</p>
      </div>

      <div aria-live={isPlaying ? "off" : "polite"} aria-atomic="true">
        <AnimatePresence mode="wait" initial={false}>
          <motion.article
            className="team-mobile-profile"
            id={profileId}
            key={member.id}
            aria-roledescription="slide"
            aria-label={`${member.name}, ${activeIndex + 1} of ${members.length}`}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
          >
            <div className="team-mobile-profile-image">
              <Image
                src={member.image}
                alt={member.imageAlt}
                fill
                sizes="(max-width: 700px) calc(100vw - 40px), (max-width: 1252px) 40vw, 474px"
              />
            </div>
            <div className="team-mobile-profile-copy">
              <span className="team-mobile-profile-title">{member.title}</span>
              <h3>{member.name}</h3>
              <p id={bioId}>{isExpanded ? member.description : preview}</p>
              {hasLongBio && (
                <button
                  type="button"
                  className="team-mobile-bio-toggle"
                  aria-expanded={isExpanded}
                  aria-controls={bioId}
                  onClick={() => {
                    setIsExpanded((current) => !current);
                    setIsPlaying(false);
                  }}
                >
                  {isExpanded ? "Show less" : "Read full bio"}
                  {isExpanded ? (
                    <ArrowUp aria-hidden="true" />
                  ) : (
                    <ArrowDown aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </motion.article>
        </AnimatePresence>
      </div>

      {members.length > 1 && (
        <div className="team-mobile-showcase-toolbar">
          <fieldset
            className="team-mobile-member-selectors"
            aria-label="Choose a team member"
          >
            {members.map((person, index) => (
              <button
                type="button"
                className={`team-mobile-member-selector${index === activeIndex ? " is-active" : ""}`}
                key={person.id}
                aria-pressed={index === activeIndex}
                aria-controls={profileId}
                onClick={() => selectMember(index)}
              >
                <span className="team-mobile-member-avatar">
                  <Image src={person.image} alt="" fill sizes="36px" />
                </span>
                <span>
                  <strong>{person.name}</strong>
                  <small>{person.title}</small>
                </span>
              </button>
            ))}
          </fieldset>
          <div className="team-mobile-carousel-controls">
            <span className="team-mobile-carousel-count" aria-hidden="true">
              {String(activeIndex + 1).padStart(2, "0")} /{" "}
              {String(members.length).padStart(2, "0")}
            </span>
            {!reduceMotion && (
              <button
                type="button"
                aria-label={
                  isPlaying ? "Pause automatic slides" : "Play automatic slides"
                }
                onClick={() => {
                  setIsPlaying((current) => !current);
                  setIsExpanded(false);
                  setHasFocus(false);
                }}
              >
                {isPlaying ? (
                  <Pause aria-hidden="true" />
                ) : (
                  <Play aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              aria-label="Previous team member"
              aria-controls={profileId}
              onClick={() => selectMember(activeIndex - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next team member"
              aria-controls={profileId}
              onClick={() => selectMember(activeIndex + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
