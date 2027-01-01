"use client";

import { LangButton, useTx } from "@/components/lang";
import type { Tx } from "@/lib/i18n";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Icon, Wordmark, type IconName } from "@/components/brand";

const NAV = (tx: Tx): { href: string; label: string; icon: IconName; }[] => [
  { href: "/dashboard", label: tx("Inicio", "Home"), icon: "overview" },
  { href: "/dashboard/map", label: tx("Mapa en vivo", "Live map"), icon: "map" },
  { href: "/dashboard/runs", label: tx("Hoy", "Today"), icon: "calendar" },
  { href: "/dashboard/routes", label: tx("Rutas", "Routes"), icon: "route" },
  { href: "/dashboard/students", label: tx("Estudiantes", "Students"), icon: "student" },
  { href: "/dashboard/fleet", label: tx("Buses y personal", "Buses and staff"), icon: "bus" },
  { href: "/dashboard/schools", label: tx("Colegios", "Schools"), icon: "school" },
  { href: "/dashboard/calendar", label: tx("Días sin bus", "Days without buses"), icon: "pause" },
  { href: "/dashboard/reports", label: tx("Reportes", "Reports"), icon: "report" },
  { href: "/dashboard/settings", label: tx("Ajustes", "Settings"), icon: "settings" },
];

export default function Sidebar({ email }: { email: string | null }) {
  const tx = useTx();
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="bt-side bt-stage">
      <div className="bt-side-brand">
        <Wordmark />
        <small className="bt-side-sub">
          {tx("Panel de la empresa", "Company dashboard")}
        </small>
      </div>

      <nav className="bt-side-nav">
        {NAV(tx).map((item) => {
          const active =
            item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={`bt-nav-link${active ? " active" : ""}`}>
              <Icon name={item.icon} size={19} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div
        className="bt-side-foot"
        style={{ marginTop: "auto", position: "relative", zIndex: 1, paddingBottom: 18 }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: 10,
            borderRadius: 12,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid var(--asphalt-line)",
          }}
        >
          <Avatar name={email ?? "Admin"} size={32} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, color: "var(--street-muted)" }}>{tx("Tu cuenta", "Your account")}</div>
            <div
              title={email ?? ""}
              style={{ fontSize: 13, color: "var(--street-ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {email ?? "Admin"}
            </div>
          </div>
          <LangButton short className="bt-lang on-dark" />
          <button
            onClick={logout}
            title={tx("Salir", "Sign out")}
            aria-label={tx("Salir", "Sign out")}
            style={{
              background: "transparent",
              border: 0,
              color: "var(--street-muted)",
              cursor: "pointer",
              padding: 6,
              borderRadius: 8,
              display: "grid",
              placeItems: "center",
            }}
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </div>
      <div className="bt-stripe" />
    </aside>
  );
}
