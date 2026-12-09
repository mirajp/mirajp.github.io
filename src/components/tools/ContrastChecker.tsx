import { useEffect, useId, useMemo, useRef, useState } from "react";

type ColorPreset = {
  label: string;
  hex: string;
};

type DemoCombination = {
  id: string;
  label: string;
  fg: string;
  bg: string;
};

type ColorPanel = {
  id: string;
  label: string;
  fgInput: string;
  bgInput: string;
  isBase: boolean;
};

type ColorPair = {
  fg: string;
  bg: string;
};

type ViewLayout = "side-by-side" | "stacked";

type WcagCriterion = {
  id: string;
  label: string;
  threshold: number;
  thresholdLabel: string;
  title: string;
  description: string;
};

const MAX_PANELS = 4;
const DEFAULT_FG = "#182220";
const DEFAULT_BG = "#FAF9F5";
const DEFAULT_LAYOUT: ViewLayout = "side-by-side";

const PRESETS: ColorPreset[] = [
  { label: "Paper", hex: "#FAF9F5" },
  { label: "Surface", hex: "#F0EEE6" },
  { label: "Ink", hex: "#182220" },
  { label: "Muted", hex: "#4E5B58" },
  { label: "Pine", hex: "#0D6B58" },
  { label: "Vermilion", hex: "#B34125" },
  { label: "White", hex: "#FFFFFF" },
  { label: "Black", hex: "#000000" },
];

const DEMO_COMBINATIONS: DemoCombination[] = [
  { id: "crisp-forest", label: "Crisp Forest", fg: "#182220", bg: "#FAF9F5" },
  { id: "forest-night", label: "Forest Night", fg: "#F2F0E8", bg: "#111716" },
  { id: "pine-paper", label: "Pine on Paper", fg: "#0D6B58", bg: "#FAF9F5" },
  { id: "vermilion", label: "Vermilion", fg: "#B34125", bg: "#FAF9F5" },
  { id: "swiss-cobalt", label: "Swiss Cobalt", fg: "#1849A9", bg: "#F5F6F8" },
  { id: "claret-press", label: "Claret Press", fg: "#8E1B2C", bg: "#FCFBF8" },
  { id: "mint-slate", label: "Mint on Slate", fg: "#47C4A5", bg: "#111716" },
  { id: "aa-large-only", label: "AA Large Only", fg: "#C14E32", bg: "#F0EEE6" },
  { id: "low-contrast", label: "Low Contrast", fg: "#8E9B97", bg: "#F0EEE6" },
];

const WCAG_CRITERIA: WcagCriterion[] = [
  {
    id: "aa-normal",
    label: "AA · normal text",
    threshold: 4.5,
    thresholdLabel: "4.5:1",
    title: "WCAG 2.2 AA — Normal text (4.5:1)",
    description:
      "Minimum contrast for body copy and text smaller than 24px regular (18pt) or 18.67px bold (14pt). Designed for readers with roughly 20/40 vision.",
  },
  {
    id: "aa-large",
    label: "AA · large text",
    threshold: 3,
    thresholdLabel: "3:1",
    title: "WCAG 2.2 AA — Large text & UI (3:1)",
    description:
      "Minimum contrast for headings at least 24px regular (18pt) or 18.67px bold (14pt). Also matches SC 1.4.11 for non-text UI controls and icons.",
  },
  {
    id: "aaa-normal",
    label: "AAA · normal text",
    threshold: 7,
    thresholdLabel: "7:1",
    title: "WCAG 2.2 AAA — Normal text (7:1)",
    description:
      "Enhanced contrast for long-form reading and high-accessibility interfaces. Supports readers with roughly 20/80 low vision without assistive tech.",
  },
  {
    id: "aaa-large",
    label: "AAA · large text",
    threshold: 4.5,
    thresholdLabel: "4.5:1",
    title: "WCAG 2.2 AAA — Large text (4.5:1)",
    description:
      "Enhanced legibility target for large display headings (24px+ regular or 18.67px+ bold) where extra clarity is desired.",
  },
];

function normalizeHex(input: string): string | null {
  let h = input.trim();
  if (!h.startsWith("#")) h = `#${h}`;
  if (/^#([0-9a-fA-F]{3})$/.test(h)) {
    h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
  }
  return /^#([0-9a-fA-F]{6})$/.test(h) ? h.toUpperCase() : null;
}

function createDefaultPanels(): ColorPanel[] {
  return [
    {
      id: "base",
      label: "Original",
      fgInput: DEFAULT_FG,
      bgInput: DEFAULT_BG,
      isBase: true,
    },
  ];
}

function parseForksQuery(value: string | null): ColorPair[] | null {
  if (value === null) return null;
  const entries = value === "" ? [] : value.split(",");
  if (entries.length > MAX_PANELS - 1) return null;

  const pairs: ColorPair[] = [];
  for (const entry of entries) {
    const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})-#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(
      entry.trim(),
    );
    if (!match) return null;
    const fg = normalizeHex(match[1]);
    const bg = normalizeHex(match[2]);
    if (!fg || !bg) return null;
    pairs.push({ fg, bg });
  }
  return pairs;
}

function parseStateFromSearch(search: string): {
  panels: ColorPanel[];
  activePanelId: string;
  viewLayout: ViewLayout;
  nextForkCounter: number;
  hasParams: boolean;
} {
  const params = new URLSearchParams(search);
  const rawFg = params.get("fg");
  const rawBg = params.get("bg");
  const rawForks = params.get("forks");
  const rawActive = params.get("active");
  const rawView = params.get("view");

  const hasParams =
    rawFg !== null ||
    rawBg !== null ||
    rawForks !== null ||
    rawActive !== null ||
    rawView !== null;

  const fg = rawFg ? normalizeHex(rawFg) : null;
  const bg = rawBg ? normalizeHex(rawBg) : null;
  const forkPairs = parseForksQuery(rawForks);

  const panels: ColorPanel[] = [
    {
      id: "base",
      label: "Original",
      fgInput: fg ?? DEFAULT_FG,
      bgInput: bg ?? DEFAULT_BG,
      isBase: true,
    },
    ...(forkPairs ?? []).map((pair, index) => ({
      id: `fork-${index + 1}`,
      label: `Fork ${index + 1}`,
      fgInput: pair.fg,
      bgInput: pair.bg,
      isBase: false,
    })),
  ];

  const activeIndex = rawActive !== null ? Number(rawActive) : 0;
  const activePanelId =
    Number.isInteger(activeIndex) &&
    activeIndex > 0 &&
    activeIndex < panels.length
      ? panels[activeIndex].id
      : "base";

  const viewLayout: ViewLayout =
    rawView === "stacked" ? "stacked" : DEFAULT_LAYOUT;

  return {
    panels,
    activePanelId,
    viewLayout,
    nextForkCounter: panels.length,
    hasParams,
  };
}

function buildShareUrl(
  panels: ColorPanel[],
  activePanelId: string,
  viewLayout: ViewLayout,
): URL | null {
  if (typeof window === "undefined") return null;
  const base = panels[0];
  const fg = normalizeHex(base?.fgInput ?? "");
  const bg = normalizeHex(base?.bgInput ?? "");
  if (!fg || !bg) return null;

  const forkPairs: string[] = [];
  for (const panel of panels.slice(1)) {
    const forkFg = normalizeHex(panel.fgInput);
    const forkBg = normalizeHex(panel.bgInput);
    if (!forkFg || !forkBg) return null;
    forkPairs.push(`${forkFg.slice(1)}-${forkBg.slice(1)}`);
  }

  const url = new URL(window.location.href);
  url.searchParams.set("fg", fg.slice(1));
  url.searchParams.set("bg", bg.slice(1));

  if (forkPairs.length > 0) {
    url.searchParams.set("forks", forkPairs.join(","));
  } else {
    url.searchParams.delete("forks");
  }

  const activeIndex = panels.findIndex((panel) => panel.id === activePanelId);
  if (activeIndex > 0) {
    url.searchParams.set("active", String(activeIndex));
  } else {
    url.searchParams.delete("active");
  }

  if (viewLayout === "stacked") {
    url.searchParams.set("view", "stacked");
  } else {
    url.searchParams.delete("view");
  }

  return url;
}

function relLuminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb.map((c) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const L1 = relLuminance(hexA);
  const L2 = relLuminance(hexB);
  const [lighter, darker] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (lighter + 0.05) / (darker + 0.05);
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) =>
    light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(Math.max(0, Math.min(255, x * 255)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function nudgeLightness(hex: string, deltaPercent: number): string {
  const [h, s, l] = hexToHsl(hex);
  const nextL = Math.max(0, Math.min(100, l + deltaPercent));
  return hslToHex(h, s, nextL);
}

function generateRandomPair(): { fg: string; bg: string } {
  const darkBg = Math.random() < 0.45;
  const bgHue = Math.floor(Math.random() * 360);
  const fgHue = (bgHue + 120 + Math.floor(Math.random() * 140)) % 360;
  if (darkBg) {
    const bg = hslToHex(bgHue, 12 + Math.random() * 28, 8 + Math.random() * 14);
    const fg = hslToHex(fgHue, 18 + Math.random() * 58, 68 + Math.random() * 26);
    return { fg, bg };
  }
  const bg = hslToHex(bgHue, 12 + Math.random() * 32, 88 + Math.random() * 10);
  const fg = hslToHex(fgHue, 24 + Math.random() * 54, 16 + Math.random() * 32);
  return { fg, bg };
}

function overallGrade(ratio: number): string {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA Large";
  return "Fail";
}

function PassBadge({
  criterion,
  ratio,
  align,
}: {
  criterion: WcagCriterion;
  ratio: number;
  align: "left" | "right";
}) {
  const tooltipId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);

  const open = hovered || focused || pinned;
  const pass = ratio >= criterion.threshold;
  const diff = Math.abs(ratio - criterion.threshold);

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPinned(false);
      }}
    >
      <button
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        aria-expanded={open}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setPinned(false);
        }}
        onClick={() => setPinned((p) => !p)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setHovered(false);
            setFocused(false);
            setPinned(false);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
          pass
            ? "border-status-success/40 bg-background text-foreground hover:bg-surface-hover"
            : "border-status-error/40 bg-background text-foreground hover:bg-surface-hover"
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium underline decoration-border-control decoration-dotted underline-offset-4">
            {criterion.label}
          </span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-foreground-muted">
            ({criterion.thresholdLabel})
          </span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-foreground-muted"
          >
            <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8 7.25V11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="8" cy="5" r="0.85" fill="currentColor" />
          </svg>
        </span>
        <span
          className={`shrink-0 rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${
            pass
              ? "bg-status-success text-on-status-success"
              : "bg-status-error text-on-status-error"
          }`}
        >
          {pass ? "PASS" : "FAIL"}
        </span>
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`absolute bottom-full z-40 w-64 pb-2 sm:w-72 ${
            align === "right" ? "left-0 sm:left-auto sm:right-0" : "left-0"
          }`}
        >
          <div className="rounded-md border border-border-control bg-foreground p-3 text-xs leading-relaxed text-background shadow-lg">
            <p className="font-semibold text-background">{criterion.title}</p>
            <p className="mt-1 text-background/85">{criterion.description}</p>
            <p className="mt-2 border-t border-background/20 pt-1.5 font-mono text-[11px] tabular-nums text-background">
              {pass
                ? `Current ${ratio.toFixed(2)}:1 · passes by +${diff.toFixed(2)}`
                : `Current ${ratio.toFixed(2)}:1 · needs +${diff.toFixed(2)} more`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function ContrastPanel({
  panel,
  isActive,
  isComparing,
  layout,
  baseFg,
  baseBg,
  baseRatio,
  canFork,
  onSelect,
  onChangeFg,
  onChangeBg,
  onSwap,
  onFork,
  onResetToBase,
  onPromoteToBase,
  onRemove,
}: {
  panel: ColorPanel;
  isActive: boolean;
  isComparing: boolean;
  layout: ViewLayout;
  baseFg: string | null;
  baseBg: string | null;
  baseRatio: number | null;
  canFork: boolean;
  onSelect: () => void;
  onChangeFg: (value: string) => void;
  onChangeBg: (value: string) => void;
  onSwap: () => void;
  onFork: () => void;
  onResetToBase: () => void;
  onPromoteToBase: () => void;
  onRemove: () => void;
}) {
  const [presetTarget, setPresetTarget] = useState<"fg" | "bg">("fg");
  const fgInputId = `${panel.id}-fg-input`;
  const bgInputId = `${panel.id}-bg-input`;

  const fg = normalizeHex(panel.fgInput);
  const bg = normalizeHex(panel.bgInput);
  const bothValid = fg !== null && bg !== null;

  const ratio = useMemo(
    () => (bothValid ? contrastRatio(fg!, bg!) : null),
    [fg, bg, bothValid],
  );

  const fgChanged = !panel.isBase && fg !== null && baseFg !== null && fg !== baseFg;
  const bgChanged = !panel.isBase && bg !== null && baseBg !== null && bg !== baseBg;
  const matchesBase = !panel.isBase && fg === baseFg && bg === baseBg;

  const ratioDelta =
    !panel.isBase && ratio !== null && baseRatio !== null ? ratio - baseRatio : null;

  const useWideSplitInside =
    (isComparing && layout === "stacked") || (!isComparing && layout === "side-by-side");

  return (
    <section
      aria-label={`${panel.label} color combination`}
      onPointerDown={onSelect}
      onFocusCapture={onSelect}
      className={`rounded-lg border bg-surface p-4 transition-colors sm:p-5 ${
        isComparing && isActive
          ? "border-primary"
          : "border-border-subtle"
      }`}
    >
      {/* Panel header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-sans text-sm font-semibold text-foreground">
            {panel.label}
          </span>
          {isComparing && isActive && (
            <span className="rounded-pill bg-primary-soft px-2 py-0.5 font-sans text-[11px] font-semibold text-on-primary-soft">
              Active
            </span>
          )}
          {ratioDelta !== null && (
            <span
              className={`rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                Math.abs(ratioDelta) < 0.005
                  ? "bg-surface-sunken text-foreground-muted"
                  : ratioDelta > 0
                    ? "bg-primary-soft text-on-primary-soft"
                    : "bg-accent-soft text-on-accent-soft"
              }`}
              title="Contrast ratio change relative to Original"
            >
              {Math.abs(ratioDelta) < 0.005
                ? "Matches original"
                : `${ratioDelta > 0 ? "+" : ""}${ratioDelta.toFixed(2)} vs original`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onSwap}
            title={`Swap text and background colors in ${panel.label}`}
            className="inline-flex h-8 items-center gap-1 rounded-sm border border-border-control bg-surface px-2.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 5.5H13M13 5.5L10.5 3M13 5.5L10.5 8M13 10.5H3M3 10.5L5.5 8M3 10.5L5.5 13"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Swap
          </button>

          {canFork && (
            <button
              type="button"
              onClick={onFork}
              title={`Copy ${panel.label}'s colors into a new fork`}
              className="inline-flex h-8 items-center gap-1 rounded-sm border border-border-control bg-surface px-2.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="5" cy="3.5" r="1.75" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="11" cy="3.5" r="1.75" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="8" cy="12.5" r="1.75" stroke="currentColor" strokeWidth="1.4" />
                <path
                  d="M5 5.25V6.5C5 7.6 5.9 8.5 7 8.5H9C10.1 8.5 11 7.6 11 6.5V5.25M8 8.5V10.75"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              Fork
            </button>
          )}

          {!panel.isBase && (
            <>
              <button
                type="button"
                onClick={onResetToBase}
                disabled={matchesBase}
                title="Reset this fork back to Original's colors"
                className="inline-flex h-8 items-center rounded-sm border border-border-control bg-surface px-2.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={onPromoteToBase}
                disabled={matchesBase}
                title="Replace Original with this fork's colors"
                className="inline-flex h-8 items-center rounded-sm border border-border-control bg-surface px-2.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45"
              >
                Use as original
              </button>
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove ${panel.label}`}
                title={`Remove ${panel.label}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-border-control bg-surface text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M4 4L12 12M12 4L4 12"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main panel body: adapts between wide horizontal split and compact vertical flow */}
      <div
        className={`mt-4 grid gap-4 ${
          useWideSplitInside ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start" : "grid-cols-1"
        }`}
      >
        {/* Left / Top: Color inputs & quick picks */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Foreground control */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={fgInputId} className="font-sans text-xs font-semibold text-foreground">
                  Text color
                </label>
                {fgChanged && (
                  <span className="font-mono text-[11px] font-medium text-accent">
                    Modified
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label={`${panel.label} text color picker`}
                  value={fg ?? "#000000"}
                  onChange={(e) => onChangeFg(e.target.value.toUpperCase())}
                  className="h-9 w-9 shrink-0 cursor-pointer rounded-sm border border-border-control bg-transparent p-0.5"
                />
                <input
                  id={fgInputId}
                  type="text"
                  value={panel.fgInput}
                  onChange={(e) => onChangeFg(e.target.value)}
                  spellCheck={false}
                  className="h-9 min-w-0 flex-1 rounded-sm border border-border-control bg-background px-2.5 font-mono text-sm text-foreground"
                />
                <div className="flex shrink-0 items-center" role="group" aria-label={`${panel.label} text lightness`}>
                  <button
                    type="button"
                    disabled={!fg}
                    onClick={() => fg && onChangeFg(nudgeLightness(fg, -5))}
                    aria-label={`Darken ${panel.label} text color`}
                    title="Darken text color (-5% lightness)"
                    className="inline-flex h-9 w-7 items-center justify-center rounded-l-sm border border-border-control bg-surface-sunken font-mono text-sm font-semibold text-foreground transition-colors hover:bg-surface-hover disabled:opacity-40"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    disabled={!fg}
                    onClick={() => fg && onChangeFg(nudgeLightness(fg, 5))}
                    aria-label={`Lighten ${panel.label} text color`}
                    title="Lighten text color (+5% lightness)"
                    className="inline-flex h-9 w-7 items-center justify-center rounded-r-sm border border-l-0 border-border-control bg-surface-sunken font-mono text-sm font-semibold text-foreground transition-colors hover:bg-surface-hover disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Background control */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={bgInputId} className="font-sans text-xs font-semibold text-foreground">
                  Background color
                </label>
                {bgChanged && (
                  <span className="font-mono text-[11px] font-medium text-accent">
                    Modified
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label={`${panel.label} background color picker`}
                  value={bg ?? "#FFFFFF"}
                  onChange={(e) => onChangeBg(e.target.value.toUpperCase())}
                  className="h-9 w-9 shrink-0 cursor-pointer rounded-sm border border-border-control bg-transparent p-0.5"
                />
                <input
                  id={bgInputId}
                  type="text"
                  value={panel.bgInput}
                  onChange={(e) => onChangeBg(e.target.value)}
                  spellCheck={false}
                  className="h-9 min-w-0 flex-1 rounded-sm border border-border-control bg-background px-2.5 font-mono text-sm text-foreground"
                />
                <div className="flex shrink-0 items-center" role="group" aria-label={`${panel.label} background lightness`}>
                  <button
                    type="button"
                    disabled={!bg}
                    onClick={() => bg && onChangeBg(nudgeLightness(bg, -5))}
                    aria-label={`Darken ${panel.label} background color`}
                    title="Darken background color (-5% lightness)"
                    className="inline-flex h-9 w-7 items-center justify-center rounded-l-sm border border-border-control bg-surface-sunken font-mono text-sm font-semibold text-foreground transition-colors hover:bg-surface-hover disabled:opacity-40"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    disabled={!bg}
                    onClick={() => bg && onChangeBg(nudgeLightness(bg, 5))}
                    aria-label={`Lighten ${panel.label} background color`}
                    title="Lighten background color (+5% lightness)"
                    className="inline-flex h-9 w-7 items-center justify-center rounded-r-sm border border-l-0 border-border-control bg-surface-sunken font-mono text-sm font-semibold text-foreground transition-colors hover:bg-surface-hover disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Single-color quick pick swatches */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border-subtle bg-surface-sunken p-2">
            <span className="font-sans text-[11px] font-medium text-foreground-muted">
              Swatch to:
            </span>
            <div
              className="inline-flex rounded-sm border border-border-control bg-surface p-0.5"
              role="group"
              aria-label={`Quick pick target for ${panel.label}`}
            >
              <button
                type="button"
                aria-pressed={presetTarget === "fg"}
                onClick={() => setPresetTarget("fg")}
                className={`rounded-sm px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors ${
                  presetTarget === "fg"
                    ? "bg-primary text-on-primary"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                Text
              </button>
              <button
                type="button"
                aria-pressed={presetTarget === "bg"}
                onClick={() => setPresetTarget("bg")}
                className={`rounded-sm px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors ${
                  presetTarget === "bg"
                    ? "bg-primary text-on-primary"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                Bg
              </button>
            </div>

            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() =>
                  presetTarget === "fg" ? onChangeFg(p.hex) : onChangeBg(p.hex)
                }
                title={`Set ${panel.label} ${presetTarget === "fg" ? "text" : "background"} color to ${p.label} (${p.hex})`}
                className="inline-flex items-center gap-1 rounded-pill border border-border-control bg-surface py-0.5 pl-1 pr-2 font-sans text-[11px] font-medium text-foreground-muted transition-colors hover:border-primary hover:text-foreground"
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-border-control"
                  style={{ backgroundColor: p.hex }}
                  aria-hidden="true"
                />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right / Bottom: Live preview + WCAG breakdown with tooltips */}
        <div>
          {!bothValid ? (
            <div className="rounded-md border border-status-error/40 bg-background p-6 text-center">
              <p className="text-sm font-medium text-error">
                Enter two valid hex colors (e.g. #182220) to check contrast.
              </p>
            </div>
          ) : (
            <>
              <div
                className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-border-control px-5 py-6 text-center"
                style={{ backgroundColor: bg!, color: fg! }}
              >
                <div className="flex flex-wrap items-baseline justify-center gap-2.5">
                  <p
                    className="text-3xl font-bold tabular-nums"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {ratio!.toFixed(2)}:1
                  </p>
                  <span
                    className="rounded-pill border px-2 py-0.5 font-mono text-xs font-semibold"
                    style={{ borderColor: "currentColor" }}
                  >
                    {overallGrade(ratio!)}
                  </span>
                </div>
                <p className="text-lg font-semibold leading-snug">
                  Large text sample, 24px+ or 18.67px bold
                </p>
                <p className="max-w-md text-sm leading-relaxed">
                  Normal text sample, 16px — the size most body copy actually ships at.
                </p>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {WCAG_CRITERIA.map((criterion, idx) => (
                  <PassBadge
                    key={criterion.id}
                    criterion={criterion}
                    ratio={ratio!}
                    align={idx % 2 === 1 ? "right" : "left"}
                  />
                ))}
              </div>
              <p className="mt-2 font-sans text-[11px] text-foreground-muted">
                Hover, focus, or click any WCAG level above for font-size rules and contrast margins.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default function ContrastChecker() {
  const [panels, setPanels] = useState<ColorPanel[]>(createDefaultPanels);
  const [activePanelId, setActivePanelId] = useState<string>("base");
  const [viewLayout, setViewLayout] = useState<ViewLayout>(DEFAULT_LAYOUT);
  const [announcement, setAnnouncement] = useState<string>("");
  const [isUrlHydrated, setIsUrlHydrated] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const forkCounterRef = useRef<number>(1);
  const shouldSyncUrlRef = useRef<boolean>(false);
  const copyTimerRef = useRef<number | undefined>(undefined);

  const basePanel = panels[0];
  const activePanel = panels.find((p) => p.id === activePanelId) ?? basePanel;
  const isComparing = panels.length > 1;
  const canFork = panels.length < MAX_PANELS;

  useEffect(() => {
    if (typeof window === "undefined") return;

    const applyFromLocation = () => {
      const parsed = parseStateFromSearch(window.location.search);
      if (parsed.hasParams) {
        forkCounterRef.current = parsed.nextForkCounter;
        setPanels(parsed.panels);
        setActivePanelId(parsed.activePanelId);
        setViewLayout(parsed.viewLayout);
        shouldSyncUrlRef.current = true;
      } else {
        forkCounterRef.current = 1;
        setPanels(createDefaultPanels());
        setActivePanelId("base");
        setViewLayout(DEFAULT_LAYOUT);
        shouldSyncUrlRef.current = false;
      }
    };

    const initial = parseStateFromSearch(window.location.search);
    if (initial.hasParams) {
      forkCounterRef.current = initial.nextForkCounter;
      setPanels(initial.panels);
      setActivePanelId(initial.activePanelId);
      setViewLayout(initial.viewLayout);
      shouldSyncUrlRef.current = true;
    }
    setIsUrlHydrated(true);

    window.addEventListener("popstate", applyFromLocation);
    return () => {
      window.removeEventListener("popstate", applyFromLocation);
      if (copyTimerRef.current !== undefined) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isUrlHydrated || !shouldSyncUrlRef.current) return;
    const nextUrl = buildShareUrl(panels, activePanelId, viewLayout);
    if (!nextUrl || nextUrl.href === window.location.href) return;
    try {
      window.history.replaceState(window.history.state, "", nextUrl);
    } catch {
      // Ignore history restrictions in sandboxed environments
    }
  }, [activePanelId, isUrlHydrated, panels, viewLayout]);

  const baseFg = normalizeHex(basePanel.fgInput);
  const baseBg = normalizeHex(basePanel.bgInput);
  const baseRatio = useMemo(
    () => (baseFg && baseBg ? contrastRatio(baseFg, baseBg) : null),
    [baseFg, baseBg],
  );
  const allPanelsValid = useMemo(
    () =>
      panels.every(
        (p) => normalizeHex(p.fgInput) !== null && normalizeHex(p.bgInput) !== null,
      ),
    [panels],
  );

  function selectPanel(id: string) {
    if (id !== activePanelId && isComparing) {
      shouldSyncUrlRef.current = true;
    }
    setActivePanelId(id);
  }

  function updatePanel(id: string, patch: Partial<Pick<ColorPanel, "fgInput" | "bgInput">>) {
    shouldSyncUrlRef.current = true;
    setPanels((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function swapPanel(id: string) {
    shouldSyncUrlRef.current = true;
    setPanels((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, fgInput: p.bgInput, bgInput: p.fgInput } : p,
      ),
    );
  }

  function forkFromPanel(sourceId: string) {
    if (panels.length >= MAX_PANELS) return;
    shouldSyncUrlRef.current = true;
    const source = panels.find((p) => p.id === sourceId) ?? basePanel;
    const forkNum = forkCounterRef.current++;
    const newId = `fork-${forkNum}`;
    const newPanel: ColorPanel = {
      id: newId,
      label: `Fork ${forkNum}`,
      fgInput: source.fgInput,
      bgInput: source.bgInput,
      isBase: false,
    };
    setPanels((prev) => [...prev, newPanel]);
    setActivePanelId(newId);
    setAnnouncement(`Forked ${source.label} into ${newPanel.label}.`);
  }

  function removeFork(id: string) {
    shouldSyncUrlRef.current = true;
    setPanels((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 1) {
        forkCounterRef.current = 1;
      }
      return next;
    });
    if (activePanelId === id) {
      setActivePanelId("base");
    }
    setAnnouncement("Removed fork.");
  }

  function clearAllForks() {
    shouldSyncUrlRef.current = true;
    setPanels((prev) => [prev[0]]);
    setActivePanelId("base");
    forkCounterRef.current = 1;
    setAnnouncement("Cleared all forks.");
  }

  function syncFromBase(id: string) {
    updatePanel(id, { fgInput: basePanel.fgInput, bgInput: basePanel.bgInput });
    setAnnouncement("Reset fork to Original colors.");
  }

  function promoteToBase(id: string) {
    const target = panels.find((p) => p.id === id);
    if (!target) return;
    updatePanel("base", { fgInput: target.fgInput, bgInput: target.bgInput });
    setAnnouncement(`Copied ${target.label} colors into Original.`);
  }

  function changeViewLayout(next: ViewLayout) {
    shouldSyncUrlRef.current = true;
    setViewLayout(next);
  }

  async function copyShareLink() {
    if (typeof window === "undefined") return;
    const nextUrl = buildShareUrl(panels, activePanelId, viewLayout);
    if (!nextUrl) {
      setAnnouncement("Enter valid hex colors in all sections before copying a share link.");
      return;
    }

    shouldSyncUrlRef.current = true;
    try {
      window.history.replaceState(window.history.state, "", nextUrl);
    } catch {
      // Ignore history restrictions in sandboxed environments
    }

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(nextUrl.href);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedLink(true);
      setAnnouncement("Shareable link copied to clipboard.");
      if (copyTimerRef.current !== undefined) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
      }, 2000);
    } else {
      setAnnouncement("Shareable URL updated in the address bar.");
    }
  }

  function applyDemoCombination(fg: string, bg: string, label: string) {
    updatePanel(activePanel.id, { fgInput: fg, bgInput: bg });
    setAnnouncement(`Applied ${label} to ${activePanel.label}.`);
  }

  function applyRandomCombination() {
    const { fg, bg } = generateRandomPair();
    applyDemoCombination(fg, bg, `random pair (${fg} on ${bg})`);
  }

  const activeFg = normalizeHex(activePanel.fgInput);
  const activeBg = normalizeHex(activePanel.bgInput);

  return (
    <div className="flex flex-col gap-5">
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>

      {/* Top Studio Toolbar: Fork action, View layout toggle, and Demo combinations */}
      <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-surface p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Fork colors primary action */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => forkFromPanel(activePanel.id)}
              disabled={!canFork}
              title={
                canFork
                  ? `Copy ${activePanel.label}'s colors into a new side-by-side section`
                  : `Maximum of ${MAX_PANELS} comparison sections reached`
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-primary px-3 font-sans text-xs font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="5" cy="3.5" r="1.75" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="11" cy="3.5" r="1.75" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="8" cy="12.5" r="1.75" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M5 5.25V6.5C5 7.6 5.9 8.5 7 8.5H9C10.1 8.5 11 7.6 11 6.5V5.25M8 8.5V10.75"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              Fork colors
            </button>

            {isComparing ? (
              <>
                <span className="rounded-pill border border-border-subtle bg-surface-sunken px-2.5 py-0.5 font-mono text-xs tabular-nums text-foreground-muted">
                  {panels.length} / {MAX_PANELS} sections
                </span>
                <button
                  type="button"
                  onClick={clearAllForks}
                  className="inline-flex h-8 items-center rounded-sm border border-border-control bg-surface px-2.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
                >
                  Clear forks
                </button>
              </>
            ) : (
              <span className="font-sans text-xs text-foreground-muted">
                Copy current colors into a companion section to tweak and compare.
              </span>
            )}
          </div>

          {/* Share link & View layout toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyShareLink}
              disabled={!allPanelsValid}
              title={
                allPanelsValid
                  ? "Copy a shareable link to these color settings"
                  : "Enter valid hex colors in all sections to share"
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-2.5 font-sans text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                copiedLink
                  ? "border-primary bg-primary-soft text-on-primary-soft"
                  : "border-border-control bg-surface text-foreground hover:bg-surface-hover"
              }`}
            >
              {copiedLink ? (
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3.5 8.5L6.5 11.5L12.5 4.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M6.75 9.25L9.25 6.75M5.25 7.25L4 8.5C2.9 9.6 2.9 11.4 4 12.5C5.1 13.6 6.9 13.6 8 12.5L9.25 11.25M10.75 8.75L12 7.5C13.1 6.4 13.1 4.6 12 3.5C10.9 2.4 9.1 2.4 8 3.5L6.75 4.75"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {copiedLink ? "Link copied" : "Copy link"}
            </button>

            <div
              className="inline-flex items-center rounded-sm border border-border-control bg-surface-sunken p-0.5"
              role="group"
              aria-label="Layout view"
            >
              <button
                type="button"
                aria-pressed={viewLayout === "side-by-side"}
                onClick={() => changeViewLayout("side-by-side")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 font-sans text-xs font-semibold transition-colors ${
                  viewLayout === "side-by-side"
                    ? "bg-primary text-on-primary"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect x="2" y="3" width="5" height="10" rx="1" stroke="currentColor" strokeWidth="1.4" />
                  <rect x="9" y="3" width="5" height="10" rx="1" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                Side by side
              </button>
              <button
                type="button"
                aria-pressed={viewLayout === "stacked"}
                onClick={() => changeViewLayout("stacked")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 font-sans text-xs font-semibold transition-colors ${
                  viewLayout === "stacked"
                    ? "bg-primary text-on-primary"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect x="2" y="2.5" width="12" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.4" />
                  <rect x="2" y="9" width="12" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                Stacked
              </button>
            </div>
          </div>
        </div>

        {/* Demo combinations strip */}
        <div className="rounded-md border border-border-subtle bg-surface-sunken p-2.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-sans text-xs font-semibold text-foreground">
                Demo combinations
              </span>
              {isComparing && (
                <span className="font-sans text-[11px] text-foreground-muted">
                  Applies to <strong className="font-semibold text-foreground">{activePanel.label}</strong>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={applyRandomCombination}
              className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-border-control bg-surface px-2.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M2.5 5H5.2L9.8 11H13.5M13.5 11L11.5 9M13.5 11L11.5 13M2.5 11H5.2L6.6 9.2M13.5 5H9.8L8.4 6.8M13.5 5L11.5 3M13.5 5L11.5 7"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Random pair
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DEMO_COMBINATIONS.map((combo) => {
              const isSelected = activeFg === combo.fg && activeBg === combo.bg;
              return (
                <button
                  key={combo.id}
                  type="button"
                  onClick={() => applyDemoCombination(combo.fg, combo.bg, combo.label)}
                  title={`Demo ${combo.label}: ${combo.fg} on ${combo.bg}`}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-2 font-sans text-xs font-medium transition-colors ${
                    isSelected
                      ? "border-primary bg-primary-soft text-on-primary-soft"
                      : "border-border-control bg-surface text-foreground hover:bg-surface-hover"
                  }`}
                >
                  <span
                    className="inline-flex h-5 w-6 items-center justify-center rounded-sm border border-border-control font-mono text-[10px] font-bold leading-none"
                    style={{ backgroundColor: combo.bg, color: combo.fg }}
                    aria-hidden="true"
                  >
                    Aa
                  </span>
                  <span>{combo.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Color panels container */}
      <div
        className={`grid gap-5 ${
          isComparing && viewLayout === "side-by-side"
            ? "grid-cols-1 md:grid-cols-2"
            : "grid-cols-1"
        }`}
      >
        {panels.map((panel) => (
          <ContrastPanel
            key={panel.id}
            panel={panel}
            isActive={panel.id === activePanel.id}
            isComparing={isComparing}
            layout={viewLayout}
            baseFg={baseFg}
            baseBg={baseBg}
            baseRatio={baseRatio}
            canFork={canFork}
            onSelect={() => selectPanel(panel.id)}
            onChangeFg={(value) => updatePanel(panel.id, { fgInput: value })}
            onChangeBg={(value) => updatePanel(panel.id, { bgInput: value })}
            onSwap={() => swapPanel(panel.id)}
            onFork={() => forkFromPanel(panel.id)}
            onResetToBase={() => syncFromBase(panel.id)}
            onPromoteToBase={() => promoteToBase(panel.id)}
            onRemove={() => removeFork(panel.id)}
          />
        ))}
      </div>
    </div>
  );
}
