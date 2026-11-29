import { formatStartedAt, type Session } from "./sessions";

type AppHeaderProps = {
  /** The screen open now, if one of the header's buttons leads to it. */
  current: "home" | "translate" | null;
  /** The open session, shown as the title. */
  session: Session | undefined;
  navigationDisabled: boolean;
  onHome: () => void;
  onTranslate: () => void;
};

/**
 * Top bar shared by every screen. It doubles as the window's title bar (`titleBarStyle: "Overlay"`
 * in tauri.conf.json): the macOS window controls sit over its left column, and dragging anywhere
 * but its controls moves the window.
 */
export default function AppHeader({
  current,
  session,
  navigationDisabled,
  onHome,
  onTranslate,
}: AppHeaderProps) {
  const buttonClass =
    "btn btn-circle btn-lg border-none bg-base-100 shadow-none hover:bg-base-300";

  return (
    <header
      data-tauri-drag-region="deep"
      className="grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-2 select-none"
    >
      <nav aria-label="Main" className="col-start-2 flex gap-2">
        <button
          type="button"
          className={buttonClass}
          aria-label="Home"
          aria-current={current === "home" ? "page" : undefined}
          disabled={navigationDisabled}
          onClick={onHome}
        >
          <HomeIcon filled={current === "home"} />
        </button>
        <button
          type="button"
          className={buttonClass}
          aria-label="Translate text"
          aria-current={current === "translate" ? "page" : undefined}
          disabled={navigationDisabled}
          onClick={onTranslate}
        >
          <TranslateIcon bold={current === "translate"} />
        </button>
      </nav>
      {session && <h1 className="truncate font-semibold">{formatStartedAt(session)}</h1>}
    </header>
  );
}

// Each icon is filled or bold while its screen is open, outlined elsewhere.

function HomeIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}

// Heroicons "language" (MIT). Its solid variant is barely heavier than the outline, so a heavier
// stroke marks the open screen instead.
function TranslateIcon({ bold }: { bold: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={bold ? 2.75 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m10.5 21 5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 0 1 6-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 0 1-3.827-5.802" />
    </svg>
  );
}
