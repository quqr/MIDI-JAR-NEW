export { default as ChordNameLink } from "./ChordNameLink.vue";
export interface ChordNameLinkProps {
  chord?: string | null;
  className?: string;
  size?: "sm" | "xl" | "2xl" | "6xl";
}
