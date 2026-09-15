import type { PianoSettings } from "@/types";
import type { KeyboardSettings } from "@/types/settings";
export function createKeyboardSettingsFromPiano(
  piano: PianoSettings,
): KeyboardSettings {
  const label = piano.showNoteNames ? piano.label : "none";
  const skin: KeyboardSettings["skin"] = "coral";
  const colors: KeyboardSettings["colors"] = piano.useThemeColors
    ? { white: null, black: null, played: null }
    : {
        white: piano.whiteKeyColor,
        black: piano.blackKeyColor,
        played: piano.pressedKeyColor,
      };
  return {
    skin,
    from: piano.from,
    to: piano.to,
    label,
    keyName: piano.keyName,
    sizes: {
      radius: piano.keyCornerRadius,
    },
    colors,
  };
}
