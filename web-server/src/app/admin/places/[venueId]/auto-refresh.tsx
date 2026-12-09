"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Recarrega os dados do server component a cada `seconds` (so com a aba visivel).
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
