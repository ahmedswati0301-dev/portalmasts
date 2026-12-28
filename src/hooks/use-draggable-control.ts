import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { toast } from "sonner";
import { useAppPreferences, useSaveAppPreferences } from "@/hooks/use-data";

type FloatingControlName = "followUps" | "assistant";

interface ActiveDrag {
  pointerId: number;
  startY: number;
  startOffset: number;
  minOffset: number;
  maxOffset: number;
  currentOffset: number;
  moved: boolean;
}

export function isNestedInteractiveTarget(target: EventTarget | null, currentTarget: HTMLElement) {
  if (!(target instanceof Element)) return false;
  const interactiveTarget = target.closest<HTMLElement>("button, a, input, [role='button']");
  return Boolean(interactiveTarget && interactiveTarget !== currentTarget);
}

export function useDraggableControl(userId: string, control: FloatingControlName) {
  const preferences = useAppPreferences();
  const { mutate: savePreferences, isPending: saving } = useSaveAppPreferences();
  const savedOffset = preferences.data?.floatingControlOffsets?.[userId]?.[control] ?? 0;
  const [offset, setOffset] = useState(savedOffset);
  const activeDrag = useRef<ActiveDrag | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    setOffset(savedOffset);
  }, [savedOffset]);

  useEffect(() => {
    const clampToViewport = () => {
      const boundsElement = document.querySelector<HTMLElement>(
        `[data-floating-control="${control}"]`,
      );
      if (!boundsElement) return;

      const bounds = boundsElement.getBoundingClientRect();
      const header = document.querySelector<HTMLElement>("[data-app-header]");
      const headerBottom = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
      const roomAbove = Math.max(0, bounds.top - headerBottom - 8);
      const roomBelow = Math.max(0, window.innerHeight - bounds.bottom - 8);
      const clampedOffset = Math.min(roomAbove, Math.max(-roomBelow, savedOffset));

      setOffset((currentOffset) =>
        currentOffset === clampedOffset ? currentOffset : clampedOffset,
      );
    };

    clampToViewport();
    window.addEventListener("resize", clampToViewport);
    const observer = new MutationObserver(clampToViewport);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("resize", clampToViewport);
      observer.disconnect();
    };
  }, [control, savedOffset]);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (
        isNestedInteractiveTarget(event.target, event.currentTarget) ||
        !preferences.data ||
        saving ||
        !event.isPrimary ||
        (event.pointerType === "mouse" && event.button !== 0)
      ) {
        return;
      }

      const boundsElement = event.currentTarget.closest<HTMLElement>("[data-floating-control]");
      const bounds = (boundsElement ?? event.currentTarget).getBoundingClientRect();
      const header = document.querySelector<HTMLElement>("[data-app-header]");
      const headerBottom = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
      const roomAbove = Math.max(0, bounds.top - headerBottom - 8);
      const roomBelow = Math.max(0, window.innerHeight - bounds.bottom - 8);
      activeDrag.current = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startOffset: offset,
        minOffset: offset - roomBelow,
        maxOffset: offset + roomAbove,
        currentOffset: offset,
        moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [offset, preferences.data, saving],
  );

  const onPointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
    const drag = activeDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaY) < 4 && !drag.moved) return;

    drag.moved = true;
    drag.currentOffset = Math.min(
      drag.maxOffset,
      Math.max(drag.minOffset, drag.startOffset - deltaY),
    );
    setOffset(drag.currentOffset);
    event.preventDefault();
  }, []);

  const onPointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const drag = activeDrag.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      activeDrag.current = null;
      if (!drag.moved) return;

      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);

      if (!preferences.data) {
        setOffset(savedOffset);
        toast.error("Could not save the floating button position.");
        return;
      }

      const userOffsets = preferences.data.floatingControlOffsets?.[userId] ?? {
        followUps: 0,
        assistant: 0,
      };
      savePreferences(
        {
          ...preferences.data,
          floatingControlOffsets: {
            ...preferences.data.floatingControlOffsets,
            [userId]: { ...userOffsets, [control]: drag.currentOffset },
          },
        },
        {
          onError: (error) => {
            setOffset(savedOffset);
            toast.error(error.message || "Could not save the floating button position.");
          },
        },
      );
    },
    [control, preferences.data, savePreferences, savedOffset, userId],
  );

  const onClickCapture = useCallback((event: MouseEvent<HTMLElement>) => {
    if (!suppressClick.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick.current = false;
  }, []);

  return {
    offset,
    style: { transform: offset ? `translateY(${-offset}px)` : undefined },
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onClickCapture,
    },
  };
}
