"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { VIEWS, type View } from "@/lib/views";

const LINKS = [
  { href: "/", ico: "◆", label: "Accueil" },
  { href: "/direct", ico: "●", label: "En direct" },
  { href: "/progression", ico: "↗", label: "Progression" },
  { href: "/equipement", ico: "⚔", label: "Équipement" },
  { href: "/donjons", ico: "⛨", label: "Donjons et raids" },
  { href: "/metiers", ico: "✂", label: "Métiers" },
  { href: "/farm", ico: "⛏", label: "Farm & or" },
  { href: "/rentabilite", ico: "⚖", label: "Rentabilité" },
  { href: "/heritage", ico: "★", label: "Héritage" },
  { href: "/actus", ico: "✉", label: "Mises à jour" },
  { href: "/guides", ico: "☰", label: "Guides" },
  { href: "/reglages", ico: "⚙", label: "Réglages" },
];

// profViews : une sous-partie par métier appris, placées avant « stock » et « zones de dépeçage »
export function Nav({ profViews = [] }: { profViews?: View[] }) {
  const path = usePathname();
  const vue = useSearchParams().get("vue");
  return (
    <nav className="nav">
      {LINKS.map((e) => {
        const on = e.href === "/" ? path === "/" : path.startsWith(e.href);
        const subs = e.href === "/metiers" ? [...profViews, ...VIEWS["/metiers"]] : VIEWS[e.href];
        const activeVue = subs?.some((s) => s.vue === vue) ? vue : subs?.[0]?.vue;
        return (
          <div key={e.href}>
            <Link href={e.href} className={on && !subs ? "on" : on ? "parent" : ""}>
              <span className="ico">{e.ico}</span>{e.label}
              {subs && <span className="chev">{on ? "▾" : "▸"}</span>}
            </Link>
            {/* Sous-menu déplié seulement sur la page concernée */}
            {subs && on && (
              <div className="nav-sub">
                {subs.map((s, i) => (
                  <Link key={s.vue} href={i === 0 ? e.href : `${e.href}?vue=${s.vue}`} className={activeVue === s.vue ? "on" : ""}>{s.label}</Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
