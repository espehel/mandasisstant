import { useState, type FormEvent, type KeyboardEvent } from "react";
import { pinyin } from "pinyin-pro";
import PastSessions from "./PastSessions";
import type { Session } from "./sessions";
import { translate, type Language } from "./translation";

type TranslateScreenProps = {
  sessions: Session[];
  onOpenSession: (sessionId: string) => void;
};

type Translation =
  | { kind: "none" }
  | { kind: "translating" }
  | { kind: "done"; source: Language; sourceText: string; target: Language; text: string }
  | { kind: "failed"; message: string };

const languageNames: Record<Language, string> = { en: "English", "zh-Hans": "中文" };
const otherLanguage: Record<Language, Language> = { en: "zh-Hans", "zh-Hans": "en" };

/** Translates typed text in the direction the toggle sets. */
export default function TranslateScreen({ sessions, onOpenSession }: TranslateScreenProps) {
  const [source, setSource] = useState<Language>("en");
  const [text, setText] = useState("");
  const [translation, setTranslation] = useState<Translation>({ kind: "none" });
  const target = otherLanguage[source];
  const isTranslating = translation.kind === "translating";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const sourceText = text.trim();
    if (sourceText === "" || isTranslating) {
      return;
    }
    setTranslation({ kind: "translating" });
    try {
      const translated = await translate(sourceText, source, target);
      setTranslation({ kind: "done", source, sourceText, target, text: translated });
    } catch (error) {
      setTranslation({ kind: "failed", message: String(error) });
    }
  }

  // ⌘↩ translates; ↩ alone starts a new line, as in any multi-line field.
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && event.metaKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 gap-2">
      <PastSessions sessions={sessions} onOpen={onOpenSession} />

      <main className="flex-1 overflow-y-auto rounded-box bg-base-100">
        <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-8">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div role="group" aria-label="Translation direction" className="flex items-center gap-2">
              <span lang={source} className="min-w-16 font-semibold">
                {languageNames[source]}
              </span>
              <button
                type="button"
                className="btn btn-circle btn-ghost btn-sm"
                aria-label={`Swap languages: translate from ${languageNames[target]}`}
                onClick={() => setSource(target)}
              >
                <SwapIcon />
              </button>
              <span lang={target} className="font-semibold">
                {languageNames[target]}
              </span>
            </div>
            <textarea
              lang={source}
              aria-label={`Text to translate from ${languageNames[source]}`}
              placeholder={source === "en" ? "Type English…" : "输入中文…"}
              rows={3}
              className="textarea textarea-lg w-full"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className="flex items-center justify-end gap-3">
              <span className="text-sm text-base-content/50">
                <kbd className="kbd kbd-sm">⌘</kbd> <kbd className="kbd kbd-sm">↩</kbd>
              </span>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={text.trim() === "" || isTranslating}
              >
                {isTranslating && (
                  <span className="loading loading-spinner loading-sm" aria-hidden="true" />
                )}
                {isTranslating ? "Translating…" : "Translate"}
              </button>
            </div>
          </form>

          <section aria-live="polite">
            <TranslationOutput translation={translation} />
          </section>
        </div>
      </main>
    </div>
  );
}

function TranslationOutput({ translation }: { translation: Translation }) {
  switch (translation.kind) {
    case "none":
    case "translating":
      return null;
    case "failed":
      return (
        <div role="alert" className="alert alert-error alert-soft">
          {translation.message}
        </div>
      );
    case "done":
      return (
        <div className="flex flex-col gap-4">
          <LanguageText
            language={translation.source}
            text={translation.sourceText}
            className="text-base-content/60"
          />
          <LanguageText
            language={translation.target}
            text={translation.text}
            className="text-2xl leading-relaxed"
          />
        </div>
      );
  }
}

/** Text in `language`, with pinyin underneath when it's Chinese. */
function LanguageText({
  language,
  text,
  className,
}: {
  language: Language;
  text: string;
  className: string;
}) {
  return (
    <div>
      <p lang={language} className={`whitespace-pre-wrap ${className}`}>
        {text}
      </p>
      {language === "zh-Hans" && (
        // Keeps runs of Latin letters and digits whole instead of spacing every character.
        <p lang="zh-Latn-pinyin" className="whitespace-pre-wrap text-base-content/60">
          {pinyin(text, { nonZh: "consecutive" })}
        </p>
      )}
    </div>
  );
}

function SwapIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
    </svg>
  );
}
