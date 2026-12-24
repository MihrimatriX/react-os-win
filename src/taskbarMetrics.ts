/** Matches --taskbar-height: 48px, or 52px on phone-width screens (taskbar.css). */
export const taskbarHeight = (): number =>
  typeof window !== "undefined" && window.innerWidth <= 620 ? 52 : 48;
