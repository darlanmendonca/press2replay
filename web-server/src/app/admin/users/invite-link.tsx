"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INVITE_TTL_DAYS } from "@/lib/invite-config";

// Link de convite, com botao de copiar. Aparece uma vez: so o hash fica no banco.
export function InviteLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sem permissao de clipboard: o campo fica selecionavel.
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>
      <p className="text-sm text-muted">
        Envie este link à pessoa (WhatsApp, por exemplo). Serve uma vez e expira em {INVITE_TTL_DAYS}{" "}
        dias. Não voltará a ser mostrado: se o perder, gere outro.
      </p>
    </div>
  );
}
