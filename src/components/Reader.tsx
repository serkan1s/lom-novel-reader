// components/Reader.tsx
"use client";

import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import type { AlignedParagraph } from "../lib/align-paragraphs";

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

type Position = {
  x: number;
  y: number;
};

const CONTROL_SIZE = 60;
const VERTICAL_EDGE_GAP = 12;
const DRAG_THRESHOLD = 5;
const DOUBLE_TAP_DELAY = 350;
const DOUBLE_TAP_DISTANCE = 36;
const POSITION_STORAGE_KEY = "lom-language-control-position";

const clampPosition = (position: Position): Position => ({
  x: Math.min(
    Math.max(0, position.x),
    Math.max(0, window.innerWidth - CONTROL_SIZE)
  ),
  y: Math.min(
    Math.max(VERTICAL_EDGE_GAP, position.y),
    Math.max(
      VERTICAL_EDGE_GAP,
      window.innerHeight - CONTROL_SIZE - VERTICAL_EDGE_GAP
    )
  ),
});

export default function Reader({
  chapter,
  initialLang,
  en,
  tr,
  alignedParagraphs,
}: Props) {
  const [lang, setLang] = useState<"tr" | "en">(initialLang);
  const [controlVisible, setControlVisible] = useState(true);
  const [controlPosition, setControlPosition] = useState<Position | null>(null);
  const controlPositionRef = useRef<Position | null>(null);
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
  useEffect(() => {
    const defaultPosition = {
      x: window.innerWidth - CONTROL_SIZE,
      y: (window.innerHeight - CONTROL_SIZE) / 2,
    };
    let initialPosition = defaultPosition;

    try {
      const savedPosition = window.localStorage.getItem(POSITION_STORAGE_KEY);
      if (savedPosition) {
        const parsed = JSON.parse(savedPosition) as Position;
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

    const onResize = () => {
      if (!controlPositionRef.current) return;
      const clampedPosition = clampPosition(controlPositionRef.current);
      controlPositionRef.current = clampedPosition;
      setControlPosition(clampedPosition);
    };

    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
    };
  }, []);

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

  const updateControlPosition = (position: Position) => {
    const nextPosition = clampPosition(position);
    controlPositionRef.current = nextPosition;
    setControlPosition(nextPosition);
  };

  const onControlPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (event.button !== 0 || !controlPositionRef.current) return;

    event.stopPropagation();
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
          "rounded-2xl border border-white/20 bg-black/60 shadow-2xl",
          "backdrop-blur-md transition-[opacity,transform,background-color,box-shadow] duration-200",
          "hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80",
          "active:scale-90 active:bg-black/85 active:shadow-[0_8px_28px_rgba(0,0,0,0.55)]",
          controlVisible
            ? "scale-100 opacity-75 hover:opacity-100 pointer-events-auto"
            : "scale-75 opacity-0 pointer-events-none",
        ].join(" ")}
        style={
          controlPosition
            ? ({
                left: controlPosition.x,
                top: controlPosition.y,
              } satisfies CSSProperties)
            : ({
                right: 0,
                top: "50%",
                transform: "translateY(-50%)",
              } satisfies CSSProperties)
        }
      >
        <span
          aria-hidden="true"
          className="grid h-10 w-10 place-items-center rounded-full border-2 border-white/55 bg-white/15 shadow-[0_0_12px_rgba(255,255,255,0.22)] transition-[transform,background-color,box-shadow] duration-150 group-active:scale-90 group-active:bg-white/25 group-active:shadow-[0_0_18px_rgba(255,255,255,0.45)]"
        >
          <span className="h-7 w-7 rounded-full border-2 border-white/80 bg-white shadow-[0_0_9px_rgba(255,255,255,0.8)] transition-[transform,opacity,box-shadow] duration-150 group-active:scale-75 group-active:opacity-80 group-active:shadow-[0_0_14px_rgba(255,255,255,1)]" />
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
