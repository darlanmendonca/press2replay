"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2Icon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";

const DEBOUNCE_MS = 350;

// Busca no topo da lista, sem botao: depois de DEBOUNCE_MS sem digitar, atualiza
// ?q=... na URL e o servidor refaz a lista (a pagina volta a 1). Enter pesquisa na
// hora. `keep` leva outros filtros (ex.: status) junto.
export function ListSearch({
  query,
  placeholder,
  keep = {},
}: {
  query: string;
  placeholder: string;
  keep?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(query);
  const [pending, startTransition] = useTransition();
  // Ultimo termo ja enviado para a URL: evita navegar duas vezes pelo mesmo texto.
  const lastPushed = useRef(query);
  const keepKey = JSON.stringify(keep);

  // Mudanca vinda de fora (voltar/avancar do navegador): acompanha. Se for o eco da
  // nossa propria navegacao, nao mexe, para nao apagar o que a pessoa ja digitou.
  useEffect(() => {
    if (query !== lastPushed.current) {
      lastPushed.current = query;
      setValue(query);
    }
  }, [query]);

  function navigate(term: string) {
    lastPushed.current = term;
    const search = new URLSearchParams();
    for (const [name, v] of Object.entries(JSON.parse(keepKey) as Record<string, string | undefined>)) {
      if (v) search.set(name, v);
    }
    if (term) search.set("q", term);
    const qs = search.toString();
    // Em transicao: a lista atual fica na tela ate a nova chegar (sem piscar o "A carregar").
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  useEffect(() => {
    const term = value.trim();
    if (term === lastPushed.current) return;
    const timer = setTimeout(() => navigate(term), DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigate so depende de keepKey e pathname
  }, [value, keepKey, pathname]);

  return (
    <form
      role="search"
      className="relative w-full max-w-md"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        const term = value.trim();
        if (term !== lastPushed.current) navigate(term);
      }}
    >
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        name="q"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        autoComplete="off"
        className="h-9 pr-8 pl-8"
      />
      {pending && (
        <Loader2Icon
          aria-hidden
          className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
        />
      )}
    </form>
  );
}
