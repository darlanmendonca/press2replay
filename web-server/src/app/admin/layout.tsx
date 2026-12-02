import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/roles";
import { requireStaff } from "@/lib/session";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  // A sessao le cookies, entao fica atras de um Suspense (Cache Components).
  return (
    <Suspense fallback={<p className="p-6 text-muted">A carregar…</p>}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const fullName = `${user.name} ${user.lastName}`;
  const initials = `${user.name[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase();
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-6">
      <header className="flex items-center justify-between border-b border-border py-4">
        <div className="flex items-center gap-6">
          <Link href="/admin" className="font-extrabold">
            press2<span className="text-brand">replay</span>
          </Link>
          <nav className="flex items-center gap-1">
            {isAdmin(user) && (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/places">Places</Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/contacts">Contacts</Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/users">Users</Link>
                </Button>
              </>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Avatar title={`${fullName}${isAdmin(user) ? " · admin" : ""}`} aria-label={fullName}>
            <AvatarFallback className="bg-surface text-xs font-bold text-brand">
              {initials}
            </AvatarFallback>
          </Avatar>
          <SignOutButton />
        </div>
      </header>
      {children}
    </div>
  );
}
