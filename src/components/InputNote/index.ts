export { default as InputNote } from "./InputNote.vue";
export interface InputNoteProps {
  active?: boolean;
  inputNote?: number | null;
  chordTonic?: number | null;
  className?: string;
}
