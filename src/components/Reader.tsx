// components/Reader.tsx
"use client";

import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { AlignedParagraph } from "../lib/align-paragraphs";
import {
  clampFloatingControlPosition,
  type FloatingControlPosition,
} from "../lib/floating-control-position";

type Payload = {
  heading: string;
  hasContent: boolean;
  sourceUrl?: string;
  errorMessage?: string;
};
type Props = {
  chapter: number;
  initialLang: "tr" | "en";
  en: Payload;
  tr: Payload;
  alignedParagraphs: AlignedParagraph[];
};

const CONTROL_SIZE = 60;
const VERTICAL_EDGE_GAP = 12;
const DRAG_THRESHOLD = 5;
const DOUBLE_TAP_DELAY = 350;
const DOUBLE_TAP_DISTANCE = 36;
const CONTROL_IDLE_DELAY = 3_000;
const CONTROL_SCALE_ANIMATION_DURATION = 360;
const POSITION_STORAGE_KEY = "lom-language-control-position";

const getVisibleViewportSize = () => ({
  width: window.visualViewport?.width ?? window.innerWidth,
  height: window.visualViewport?.height ?? window.innerHeight,
});

const clampPosition = (position: FloatingControlPosition) =>
  clampFloatingControlPosition(
    position,
    getVisibleViewportSize(),
    CONTROL_SIZE,
    VERTICAL_EDGE_GAP
  );

type FloatingControlAppearance = {
  resolved: boolean;
  visible: boolean;
  pressed: boolean;
  recentlyActive: boolean;
};

export const getFloatingControlAppearanceClassName = ({
  resolved,
  visible,
  pressed,
  recentlyActive,
}: FloatingControlAppearance) => {
  if (!resolved) {
    return "invisible scale-100 bg-black/35 opacity-0 pointer-events-none";
  }

  if (!visible) {
    return "invisible scale-75 bg-black/35 opacity-0 pointer-events-none";
  }

  if (pressed) {
    return "visible scale-100 bg-white/55 opacity-80 shadow-[0_10px_30px_rgba(0,0,0,0.42)] pointer-events-auto";
  }

  if (recentlyActive) {
    return "visible scale-100 bg-black/75 opacity-75 shadow-[0_8px_24px_rgba(0,0,0,0.4)] pointer-events-auto";
  }

  return "visible scale-100 bg-black/35 opacity-40 shadow-[0_8px_24px_rgba(0,0,0,0.32)] pointer-events-auto";
};

export const getFloatingControlScaleAnimationClassName = (
  animating: boolean
) =>
  animating
    ? "animate-[floating-control-press_360ms_cubic-bezier(0.22,1,0.36,1)]"
    : "";

export default function Reader({
  chapter,
  initialLang,
  en,
  tr,
  alignedParagraphs,
}: Props) {
  const [lang, setLang] = useState<"tr" | "en">(initialLang);
  const [controlVisible, setControlVisible] = useState(true);
  const [controlPosition, setControlPosition] =
    useState<FloatingControlPosition | null>(null);
  const [controlPressed, setControlPressed] = useState(false);
  const [controlScaleAnimating, setControlScaleAnimating] = useState(false);
  const [controlRecentlyActive, setControlRecentlyActive] = useState(false);
  const controlPositionRef = useRef<FloatingControlPosition | null>(null);
  const controlIdleTimerRef = useRef<number | null>(null);
  const controlScaleAnimationFrameRef = useRef<number | null>(null);
  const controlScaleAnimationTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const copy = {
    tr: {
      toggleLabel: "Türkçe → English",
      errorTitle: "İçerik yüklenemedi",
      errorBody:
        "Bölümü şu anda gösteremiyoruz. İnternet bağlantınızı kontrol edip tekrar deneyebilir ya da kaynağı yeni bir sekmede açabilirsiniz.",
      openSource: "Kaynağı tarayıcıda aç",
      emptyMessage: "Bu bölüm için görüntülenecek bir içerik bulunamadı.",
    },
    en: {
      toggleLabel: "English → Türkçe",
      errorTitle: "Content unavailable",
      errorBody:
        "We couldn't display this chapter right now. Please check your connection, retry later, or open the original source in a new tab.",
      openSource: "Open source in browser",
      emptyMessage: "There is no content to display for this chapter yet.",
    },
  } as const;

  // URL'de lang paramını fetch tetiklemeden güncelle
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    sp.set("ch", String(chapter));
    sp.set("lang", lang);
    const url = `${window.location.pathname}?${sp.toString()}`;
    window.history.replaceState(null, "", url);
  }, [lang, chapter]);

  // İlk konumu sağ kenarın ortasına yerleştir; daha önce sürüklendiyse geri yükle.
  useLayoutEffect(() => {
    const initialViewport = getVisibleViewportSize();
    const defaultPosition = {
      x: initialViewport.width - CONTROL_SIZE,
      y: (initialViewport.height - CONTROL_SIZE) / 2,
    };
    let initialPosition = defaultPosition;

    try {
      const savedPosition = window.localStorage.getItem(POSITION_STORAGE_KEY);
      if (savedPosition) {
        const parsed = JSON.parse(savedPosition) as FloatingControlPosition;
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          initialPosition = parsed;
        }
      }
    } catch {
      // localStorage kullanılamıyorsa kontrol varsayılan konumda çalışmaya devam eder.
    }

    const nextPosition = clampPosition(initialPosition);
    controlPositionRef.current = nextPosition;
    setControlPosition(nextPosition);

    let previousViewportWidth = initialViewport.width;
    const onResize = () => {
      if (!controlPositionRef.current) return;
      const nextViewport = getVisibleViewportSize();

      // iOS Safari araç çubuğu açılıp kapanırken yalnızca yükseklik değişir.
      // Bu olayda kullanıcının seçtiği ekran konumunu yeniden hesaplama.
      if (Math.abs(nextViewport.width - previousViewportWidth) < 1) return;

      previousViewportWidth = nextViewport.width;
      const clampedPosition = clampPosition(controlPositionRef.current);
      controlPositionRef.current = clampedPosition;
      setControlPosition(clampedPosition);
    };

    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(
    () => () => {
      if (controlIdleTimerRef.current !== null) {
        window.clearTimeout(controlIdleTimerRef.current);
      }
      if (controlScaleAnimationFrameRef.current !== null) {
        window.cancelAnimationFrame(controlScaleAnimationFrameRef.current);
      }
      if (controlScaleAnimationTimerRef.current !== null) {
        window.clearTimeout(controlScaleAnimationTimerRef.current);
      }
    },
    []
  );

  // Sayfadaki çift tıklama/çift dokunma kontrolü gizler veya gösterir.
  useEffect(() => {
    let pagePointer:
      | {
          pointerId: number;
          pointerType: string;
          startX: number;
          startY: number;
        }
      | null = null;
    let lastTap:
      | {
          pointerType: string;
          x: number;
          y: number;
          time: number;
        }
      | null = null;

    const isInteractiveTarget = (target: EventTarget | null) =>
      target instanceof Element &&
      Boolean(
        target.closest(
          [
            "[data-floating-language-control]",
            "button",
            "a",
            "input",
            "select",
            "textarea",
            "summary",
            "[role='button']",
            "[role='link']",
            "[contenteditable='true']",
          ].join(",")
        )
      );

    const onPointerDown = (event: PointerEvent) => {
      if (
        event.button !== 0 ||
        !event.isPrimary ||
        isInteractiveTarget(event.target)
      ) {
        pagePointer = null;
        lastTap = null;
        return;
      }

      pagePointer = {
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        startX: event.clientX,
        startY: event.clientY,
      };
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!pagePointer || pagePointer.pointerId !== event.pointerId) return;

      const distance = Math.hypot(
        event.clientX - pagePointer.startX,
        event.clientY - pagePointer.startY
      );

      const pointer = pagePointer;
      pagePointer = null;

      if (distance > DRAG_THRESHOLD || isInteractiveTarget(event.target)) {
        lastTap = null;
        return;
      }

      const now = performance.now();
      const isDoubleTap =
        lastTap !== null &&
        lastTap.pointerType === pointer.pointerType &&
        now - lastTap.time <= DOUBLE_TAP_DELAY &&
        Math.hypot(
          event.clientX - lastTap.x,
          event.clientY - lastTap.y
        ) <= DOUBLE_TAP_DISTANCE;

      if (isDoubleTap) {
        event.preventDefault();
        lastTap = null;
        setControlVisible((current) => !current);
        return;
      }

      lastTap = {
        pointerType: pointer.pointerType,
        x: event.clientX,
        y: event.clientY,
        time: now,
      };
    };

    const onPointerCancel = () => {
      pagePointer = null;
    };

    const onDoubleClick = (event: MouseEvent) => {
      if (!isInteractiveTarget(event.target)) {
        event.preventDefault();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerCancel);
    document.addEventListener("dblclick", onDoubleClick);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerCancel);
      document.removeEventListener("dblclick", onDoubleClick);
    };
  }, []);

  const updateControlPosition = (position: FloatingControlPosition) => {
    const nextPosition = clampPosition(position);
    controlPositionRef.current = nextPosition;
    setControlPosition(nextPosition);
  };

  const keepControlActive = () => {
    if (controlIdleTimerRef.current !== null) {
      window.clearTimeout(controlIdleTimerRef.current);
    }

    setControlRecentlyActive(true);
    controlIdleTimerRef.current = window.setTimeout(() => {
      controlIdleTimerRef.current = null;
      setControlRecentlyActive(false);
    }, CONTROL_IDLE_DELAY);
  };

  const restartControlScaleAnimation = () => {
    if (controlScaleAnimationFrameRef.current !== null) {
      window.cancelAnimationFrame(controlScaleAnimationFrameRef.current);
    }
    if (controlScaleAnimationTimerRef.current !== null) {
      window.clearTimeout(controlScaleAnimationTimerRef.current);
    }

    setControlScaleAnimating(false);
    controlScaleAnimationFrameRef.current = window.requestAnimationFrame(() => {
      controlScaleAnimationFrameRef.current = null;
      setControlScaleAnimating(true);
      controlScaleAnimationTimerRef.current = window.setTimeout(() => {
        controlScaleAnimationTimerRef.current = null;
        setControlScaleAnimating(false);
      }, CONTROL_SCALE_ANIMATION_DURATION + 50);
    });
  };

  const onControlPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (event.button !== 0 || !controlPositionRef.current) return;

    event.stopPropagation();
    setControlPressed(true);
    keepControlActive();
    restartControlScaleAnimation();
    const bounds = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    suppressClickRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onControlPointerMove = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >
      DRAG_THRESHOLD
    ) {
      drag.moved = true;
    }

    if (!drag.moved) return;
    event.preventDefault();
    updateControlPosition({
      x: event.clientX - drag.offsetX,
      y: event.clientY - drag.offsetY,
    });
  };

  const onControlPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    event.stopPropagation();
    setControlPressed(false);
    keepControlActive();
    suppressClickRef.current = drag.moved;
    dragRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (drag.moved && controlPositionRef.current) {
      try {
        window.localStorage.setItem(
          POSITION_STORAGE_KEY,
          JSON.stringify(controlPositionRef.current)
        );
      } catch {
        // Konum kaydedilemese de sürükleme davranışı etkilenmez.
      }
    }
  };

  const onControlClick = () => {
    keepControlActive();

    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setLang((current) => (current === "en" ? "tr" : "en"));
  };

  const data = lang === "en" ? en : tr;
  const { toggleLabel, errorTitle, errorBody, openSource, emptyMessage } =
    copy[lang];
  const hasContent = data.hasContent;

  return (
    <>
      {/* AssistiveTouch benzeri, sürüklenebilir dil kontrolü */}
      <button
        type="button"
        data-floating-language-control
        onClick={onControlClick}
        onPointerDown={onControlPointerDown}
        onPointerMove={onControlPointerMove}
        onPointerUp={onControlPointerUp}
        onPointerCancel={onControlPointerUp}
        aria-label={toggleLabel}
        title={toggleLabel}
        className={[
          "group fixed z-50 grid h-[60px] w-[60px] touch-none select-none place-items-center",
          "rounded-2xl backdrop-blur-md",
          "transition-[opacity,scale,background-color,box-shadow] duration-150 ease-out",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80",
          getFloatingControlAppearanceClassName({
            resolved: controlPosition !== null,
            visible: controlVisible,
            pressed: controlPressed,
            recentlyActive: controlRecentlyActive,
          }),
          getFloatingControlScaleAnimationClassName(controlScaleAnimating),
        ].join(" ")}
        style={
          controlPosition
            ? ({
                left: controlPosition.x,
                top: controlPosition.y,
                transform: "translate3d(0, 0, 0)",
                WebkitTapHighlightColor: "transparent",
                willChange: "transform, scale, opacity",
              } satisfies CSSProperties)
            : ({
                visibility: "hidden",
              } satisfies CSSProperties)
        }
      >
        <span
          aria-hidden="true"
          className="grid h-10 w-10 place-items-center rounded-full border-2 border-white/45 bg-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.2)] transition-colors duration-200 ease-out group-active:bg-white/30"
        >
          <span className="h-7 w-7 rounded-full border-2 border-white/75 bg-white/75 shadow-[0_2px_7px_rgba(0,0,0,0.18)] transition-colors duration-200 ease-out" />
        </span>
      </button>

      <main className="container mx-auto px-3.5 py-8 [overflow-anchor:none]">
        <div className="mb-6 grid">
          <h1
            aria-hidden={lang !== "en"}
            className={[
              "col-start-1 row-start-1 text-xl font-bold whitespace-pre-line",
              lang === "en"
                ? "visible"
                : "invisible pointer-events-none select-none",
            ].join(" ")}
          >
            {en.heading}
          </h1>
          <h1
            aria-hidden={lang !== "tr"}
            className={[
              "col-start-1 row-start-1 text-xl font-bold whitespace-pre-line",
              lang === "tr"
                ? "visible"
                : "invisible pointer-events-none select-none",
            ].join(" ")}
          >
            {tr.heading}
          </h1>
        </div>
        {data.errorMessage && (
          <div
            role="alert"
            className="mb-6 space-y-2 rounded-md border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
          >
            <p className="font-semibold text-amber-50">{errorTitle}</p>
            <p>{errorBody}</p>
            {data.sourceUrl && (
              <p>
                <a
                  className="underline underline-offset-2"
                  href={data.sourceUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {openSource}
                </a>
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                setLang((current) => (current === "en" ? "tr" : "en"))
              }
              className="mt-3 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-medium border border-white/20 backdrop-blur shadow-lg"
              aria-label="Toggle language"
              title="Toggle language"
            >
              {toggleLabel}
            </button>
          </div>
        )}
        {hasContent ? (
          <div className="prose prose-invert max-w-none space-y-5 text-base font-normal leading-7 tracking-normal">
            {alignedParagraphs.map((paragraph, index) => (
              <div className="grid" key={index}>
                <p
                  aria-hidden={lang !== "en"}
                  className={[
                    "col-start-1 row-start-1",
                    lang === "en"
                      ? "visible"
                      : "invisible pointer-events-none select-none",
                  ].join(" ")}
                  dangerouslySetInnerHTML={{ __html: paragraph.enHtml }}
                />
                <p
                  aria-hidden={lang !== "tr"}
                  className={[
                    "col-start-1 row-start-1",
                    lang === "tr"
                      ? "visible"
                      : "invisible pointer-events-none select-none",
                  ].join(" ")}
                  dangerouslySetInnerHTML={{ __html: paragraph.trHtml }}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-white/60">{emptyMessage}</p>
        )}
      </main>
    </>
  );
}
