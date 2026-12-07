"use client";

import {
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

type Drag = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
};

export function useAdminReorder({
  canReorder,
  targetAt,
  onMove,
  autoScroll = false,
}: {
  canReorder: boolean;
  targetAt: (x: number, y: number) => string | undefined;
  onMove: (id: string, targetId: string) => void;
  autoScroll?: boolean;
}) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const frame = useRef(0);
  const listeners = useRef<AbortController | null>(null);
  const suppressClick = useRef(false);

  useEffect(
    () => () => {
      listeners.current?.abort();
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const clearDrag = () => {
    listeners.current?.abort();
    listeners.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    drag.current = null;
    setDraggedId(null);
    setDropTarget(null);
  };

  const updateDropTarget = (current: Drag) => {
    const target = targetAt(current.x, current.y);
    setDropTarget(target && target !== current.id ? target : null);
  };

  const scrollWhileDragging = () => {
    const current = drag.current;
    if (!current?.active) return;
    const edge = 84;
    const bottomEdge = window.innerHeight - edge;
    const delta =
      current.y < edge ? current.y - edge : Math.max(0, current.y - bottomEdge);
    if (delta) {
      window.scrollBy({
        top: Math.max(-24, Math.min(24, delta / 4)),
        behavior: "instant",
      });
      updateDropTarget(current);
    }
    frame.current = requestAnimationFrame(scrollWhileDragging);
  };

  const moveDrag = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    current.x = event.clientX;
    current.y = event.clientY;
    if (!current.active) {
      if (
        Math.hypot(current.x - current.startX, current.y - current.startY) < 6
      )
        return;
      current.active = true;
      suppressClick.current = true;
      setDraggedId(current.id);
      if (autoScroll)
        frame.current = requestAnimationFrame(scrollWhileDragging);
    }
    updateDropTarget(current);
  };

  const finishDrag = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const target = current.active
      ? targetAt(event.clientX, event.clientY)
      : undefined;
    clearDrag();
    if (canReorder && target && current.id !== target)
      onMove(current.id, target);
  };

  const startDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
    id: string,
  ) => {
    if (!canReorder || !event.isPrimary || event.button !== 0) return;
    listeners.current?.abort();
    suppressClick.current = false;
    drag.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
    };
    const controller = new AbortController();
    listeners.current = controller;
    const options = { capture: true, signal: controller.signal };
    window.addEventListener("pointermove", moveDrag, options);
    window.addEventListener("pointerup", finishDrag, options);
    window.addEventListener("pointercancel", clearDrag, options);
    window.addEventListener("blur", clearDrag, { signal: controller.signal });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const preventDragClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!suppressClick.current || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    draggedId,
    dropTarget,
    startDrag,
    preventDragClick,
  };
}
