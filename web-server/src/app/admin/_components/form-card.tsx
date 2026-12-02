import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Secao de um formulario do admin: um Card com titulo e descricao. Formularios
// com varios grupos usam um FormCard por grupo; os botoes ficam numa barra abaixo.
export function FormCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-bold">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
