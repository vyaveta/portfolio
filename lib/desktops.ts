// Desktops (Spaces), as far as anything outside the window manager needs to know them: how many there are and which
// one is showing. The window manager (components/window-manager/store.tsx) owns them and keeps this up to date;
// Siri's brain runs apart from React and has no other way to look.

/** As many desktops as the strip in Mission Control has room for. */
export const MAX_DESKTOPS = 6;

let current = { count: 1, showing: 0 };

/** How many desktops there are, and which one is showing (0 is Desktop 1). */
export const desktopInfo = () => current;

export function publishDesktops(count: number, showing: number) {
  if (current.count !== count || current.showing !== showing) current = { count, showing };
}
