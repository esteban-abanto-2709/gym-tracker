import { useEffect, useRef, useState } from "react";

export type SwipeDirection = "forward" | "back";

interface SwipeOptions {
  canSwipe: (direction: SwipeDirection) => boolean;
  onSwipe: (direction: SwipeDirection) => (() => void) | null;
}

interface Drag {
  row: HTMLElement;
  pointerId: number;
  x: number;
  y: number;
  dx: number;
  active: boolean;
}

const START_PX = 10;
const RESIST_PX = 14;
const SLIDE_MS = 150;
const RETURN = "transform 0.18s ease-out";

const threshold = (width: number) => Math.min(80, width * 0.22);

export const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export function blurField(): void {
  if (document.activeElement instanceof HTMLInputElement)
    document.activeElement.blur();
}

export function useSwipe({ canSwipe, onSwipe }: SwipeOptions) {
  const drag = useRef<Drag | null>(null);
  const swiped = useRef(false);
  const settle = useRef<(() => void) | null>(null);
  const [direction, setDirection] = useState<SwipeDirection | null>(null);

  useEffect(
    () => () => {
      const finish = settle.current;
      settle.current = null;
      finish?.();
    },
    [],
  );

  const moveTo = (row: HTMLElement, transform: string, transition: string) => {
    row.style.transition = reducedMotion() ? "none" : transition;
    row.style.transform = transform;
  };

  const release = (row: HTMLElement, dx: number) => {
    const way = dx > 0 ? "forward" : "back";
    const reached = canSwipe(way) && Math.abs(dx) >= threshold(row.offsetWidth);
    const action = reached ? onSwipe(way) : null;
    if (!action) {
      moveTo(row, "", RETURN);
      return;
    }
    const finish = () => {
      moveTo(row, "", "none");
      setDirection(null);
      action();
    };
    if (reducedMotion()) {
      finish();
      return;
    }
    settle.current = finish;
    moveTo(row, `translateX(${dx > 0 ? 100 : -100}%)`, RETURN);
    setTimeout(() => {
      if (settle.current !== finish) return;
      settle.current = null;
      finish();
    }, SLIDE_MS);
  };

  const handlers = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      swiped.current = false;
      const row = event.currentTarget;
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        settle.current ||
        !row.contains(event.target as Node)
      )
        return;
      drag.current = {
        row,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        dx: 0,
        active: false,
      };
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) return;
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      if (!current.active) {
        if (Math.abs(dy) > START_PX && Math.abs(dy) > Math.abs(dx)) {
          drag.current = null;
          return;
        }
        if (Math.abs(dx) < START_PX) return;
        current.active = true;
        blurField();
        if (event.pointerType === "mouse")
          current.row.setPointerCapture?.(event.pointerId);
      }
      const way = dx > 0 ? "forward" : "back";
      current.dx = canSwipe(way)
        ? dx
        : Math.sign(dx) * Math.min(RESIST_PX, Math.abs(dx) / 6);
      setDirection(way);
      moveTo(current.row, `translateX(${current.dx}px)`, "none");
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) return;
      drag.current = null;
      if (!current.active) return;
      swiped.current = true;
      blurField();
      release(current.row, current.dx);
    },
    onPointerCancel: () => {
      const current = drag.current;
      drag.current = null;
      if (current?.active) moveTo(current.row, "", RETURN);
    },
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      if (!swiped.current || event.detail === 0) return;
      swiped.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onDragStart: (event: React.DragEvent<HTMLElement>) =>
      event.preventDefault(),
  };

  return { direction, handlers };
}
