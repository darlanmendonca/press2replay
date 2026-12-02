import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";

// Cabecalho padrao das telas do admin: voltar (opcional), titulo, descricao e acoes.
export function PageHeader({
  title,
  description,
  back,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  children?: React.ReactNode; // acoes (botoes) alinhadas a direita
}) {
  return (
    <header className="mb-8">
      {back && (
        <Link
          href={back.href}
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-brand"
        >
          <ArrowLeftIcon className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">{title}</h1>
          {description && <p className="mt-2 text-muted">{description}</p>}
        </div>
        {children && <div className="flex items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}
