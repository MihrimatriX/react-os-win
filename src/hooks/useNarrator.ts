import { useEffect, useRef } from "react";

const ROLES: [selector: string, name: string][] = [
  ["[role='switch']", "anahtar"],
  ["[role='tab']", "sekme"],
  ["[role^='menuitem']", "menü öğesi"],
  ["[role='checkbox'], input[type='checkbox']", "onay kutusu"],
  ["input[type='range']", "kaydırıcı"],
  ["select", "açılan kutu"],
  ["button, [role='button']", "düğme"],
  ["a[href]", "bağlantı"],
  ["input, textarea, [contenteditable='true']", "metin kutusu"],
];

const nameOf = (element: HTMLElement): string => {
  const labelledBy = (element.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .map((id) => (id ? document.getElementById(id)?.textContent : ""))
    .join(" ");
  const label = (element as HTMLInputElement).labels?.[0]?.textContent;
  const isField = element.matches("input, textarea, select, [contenteditable='true']");
  const name =
    labelledBy.trim() ||
    element.getAttribute("aria-label") ||
    label ||
    (isField ? "" : element.innerText) ||
    element.title ||
    element.getAttribute("placeholder") ||
    "";
  return name.replace(/\s+/g, " ").trim().slice(0, 160);
};

/** "Wi-Fi, anahtar, açık". What is typed into a field is never read out. */
const describe = (element: HTMLElement): string => {
  const name = nameOf(element);
  const role = ROLES.find(([selector]) => element.matches(selector))?.[1];
  const checked = element.getAttribute("aria-checked");
  const state = checked
    ? checked === "true"
      ? "açık"
      : "kapalı"
    : element.getAttribute("aria-selected") === "true"
      ? "seçili"
      : element.matches("input[type='range']")
        ? (element as HTMLInputElement).value
        : element instanceof HTMLSelectElement
          ? element.selectedOptions[0]?.text
          : "";
  return name || role ? [name, role, state].filter(Boolean).join(", ") : "";
};

export const canNarrate = () => "speechSynthesis" in window;

/** Reads the focused control aloud, at the system volume, while it is on. */
export const useNarrator = (active: boolean, volume: number) => {
  const level = useRef(volume);
  useEffect(() => {
    level.current = volume;
  }, [volume]);

  useEffect(() => {
    if (!active || !canNarrate()) return;
    let timer = 0;

    const speak = (text: string) => {
      speechSynthesis.cancel();
      if (!text || level.current === 0) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "tr-TR";
      utterance.volume = level.current / 100;
      speechSynthesis.speak(utterance);
    };
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) speak(describe(event.target));
    };
    // A switch keeps the focus when it changes, so its new state is read too.
    const onClick = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const element = document.activeElement;
        if (element instanceof HTMLElement && element.hasAttribute("aria-checked")) {
          speak(describe(element));
        }
      }, 100);
    };

    speak("Ekran Okuyucusu açık");
    document.addEventListener("focusin", onFocus);
    document.addEventListener("click", onClick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("click", onClick);
      speechSynthesis.cancel();
    };
  }, [active]);
};
