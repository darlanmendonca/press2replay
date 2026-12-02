"use client";

import { useTransition } from "react";
import { CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toggleHandledAction } from "./actions";

export function HandledButton({ id, handled }: { id: string; handled: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant={handled ? "ghost" : "outline"}
      disabled={pending}
      onClick={() => start(() => toggleHandledAction(id, !handled))}
    >
      {handled ? (
        "Voltar a novo"
      ) : (
        <>
          <CheckIcon data-icon="inline-start" />
          Marcar respondido
        </>
      )}
    </Button>
  );
}
