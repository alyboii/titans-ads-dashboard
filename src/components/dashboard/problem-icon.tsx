import { CircleOff, CloudOff, Hourglass, KeyRound, Lock, type LucideIcon } from "lucide-react";
import type { ProblemKind } from "@/lib/report";

/** One picture per reason, so the menu, the notices and the full messages match. */
export const PROBLEM_ICONS: Record<ProblemKind, LucideIcon> = {
  token: KeyRound,
  permission: Lock,
  rate_limit: Hourglass,
  too_much_data: CircleOff,
  unavailable: CloudOff,
  unexpected: CircleOff,
};
