export type Role = "method" | "grounding" | "quality" | "shape" | "audience";
export type Track = "all" | "everyday" | "coding";
export type Task = {
  id: string;
  text: string;
  track?: "coding";
};
export type Anchor = {
  id: string;
  word: string;
  complexity: "simple" | "intermediate" | "complex";
  role: Role;
  meaning: string;
  clause: string;
  why?: string;
  tech: boolean;
  track?: "coding";
  conflicts: string[];
  guide?: {
    source: keyof typeof import("./daily").guides;
    date: string;
    section: string;
    when: string;
    example: string;
  };
};
export type Face = { surface: string; anchorId: string };
export type Live = { task: string; steps: string[]; ids: string[]; ticket: string };
export type Deal = {
  live?: Live;
  id: string;
  taskId: string;
  reels: [Face, Face];
  frames: [number, number];
};
export type Held = [boolean, boolean, boolean];
export type Spin = {
  id: string;
  taskId: string;
  task: string;
  ticket?: string;
  reels: [Face];
  wheel: string[];
};
