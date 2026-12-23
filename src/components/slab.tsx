"use client";

import { usePathname } from "next/navigation";

// Lives in the root layout, so it stays mounted and can animate between routes.
export function Slab() {
  return <div aria-hidden="true" className="slab" data-wide={usePathname() === "/login"} />;
}
