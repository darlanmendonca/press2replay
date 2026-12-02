"use client";

import { useActionState, useState } from "react";
import { CheckIcon, CopyIcon, KeyRoundIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormError } from "../../_components/form-error";
import { rotateEdgeKeyAction, type FormState } from "../actions";

const initialState: FormState = {};

export function EdgeKeyPanel({
  venueId,
  hasKey,
  createdAt,
}: {
  venueId: string;
  hasKey: boolean;
  createdAt: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    rotateEdgeKeyAction.bind(null, venueId),
    initialState,
  );
  const [copied, setCopied] = useState(false);

  const snippet = state.edgeKey ? `VENUE_ID=${venueId}\nEDGE_API_KEY=${state.edgeKey}` : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
    } catch {
      setCopied(false); // sem permissao de clipboard: o utilizador copia o texto a mao
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {hasKey
          ? `Chave ativa, criada em ${createdAt}. Só o hash fica guardado: não dá para a ver outra vez.`
          : "Este place ainda não tem chave. Sem ela o edge não consegue enviar replays."}
      </p>

      {state.edgeKey && (
        <Alert>
          <KeyRoundIcon />
          <AlertTitle className="text-brand">Copie já: esta chave não volta a aparecer.</AlertTitle>
          <AlertDescription>
            <pre className="mt-2 overflow-x-auto rounded-md bg-background p-3 font-mono text-xs text-foreground">
              {snippet}
            </pre>
            <Button type="button" variant="outline" size="sm" onClick={copy} className="mt-3">
              {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
            <p className="mt-3 text-xs">
              Cole no <code>edge.env</code> do edge (em <code>/etc/press2replay/</code> no Raspberry)
              e reinicie o serviço.
            </p>
          </AlertDescription>
        </Alert>
      )}
      <FormError message={state.error} />

      <form
        action={formAction}
        onSubmit={(event) => {
          if (
            hasKey &&
            !window.confirm("Gerar uma chave nova? A chave atual deixa de funcionar imediatamente.")
          ) {
            event.preventDefault();
          }
        }}
      >
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "A gerar…" : hasKey ? "Gerar nova chave" : "Gerar chave"}
        </Button>
      </form>
    </div>
  );
}
