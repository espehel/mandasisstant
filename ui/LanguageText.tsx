import { pinyin } from "pinyin-pro";
import type { Language } from "./translation";

/** Text in `language`, with pinyin underneath when it's Chinese. */
export default function LanguageText({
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
