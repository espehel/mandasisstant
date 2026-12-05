// Typed call to the translate command in core/src/commands.rs. `invoke` doesn't check the command
// name, argument casing or payload at runtime, so keep this file aligned with the Rust signature.
import { invoke } from "@tauri-apps/api/core";
import type { Language } from "./bindings/Language";

export type { Language };

/** The language each one translates into. */
export const otherLanguage: Record<Language, Language> = { en: "zh-Hans", "zh-Hans": "en" };

/**
 * Translates `text` on-device from `from` into `to`. Rejects with a message to show the user, such
 * as which languages to download in System Settings.
 */
export function translate(text: string, from: Language, to: Language): Promise<string> {
  return invoke("translate", { text, from, to });
}
