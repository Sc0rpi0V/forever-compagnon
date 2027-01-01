"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

type Sub = { vue: string; label: string };
type Entry = { href: string; ico: string; label: string; subs?: Sub[] };

// Les sous-menus correspondent au paramètre ?vue= de la page (le premier est la vue par défaut, sans paramètre)
const LINKS: Entry[] = [
  { href: "/", ico: "◆", label: "Accueil" },
  { href: "/direct", ico: "●", label: "En direct" },
  { href: "/progression", ico: "↗", label: "Progression" },
  { href: "/equipement", ico: "⚔", label: "Équipement", subs: [
    { vue: "porte", label: "Équipement porté" },
    { vue: "crafts", label: "Crafts de tes métiers" },
    { vue: "paliers", label: "Par palier de 5 niveaux" },
    { vue: "fin", label: "Fin de jeu" },
  ] },
  { href: "/metiers", ico: "✂", label: "Métiers" },
  { href: "/farm", ico: "⛏", label: "Farm & or" },
  { href: "/rentabilite", ico: "⚖", label: "Rentabilité", subs: [
    { vue: "crafts", label: "Classement des crafts" },
    { vue: "cuir", label: "Vendre ou transformer" },
  ] },
  { href: "/heritage", ico: "★", label: "Héritage" },
  { href: "/actus", ico: "✉", label: "Mises à jour" },
  { href: "/guides", ico: "☰", label: "Guides" },
  { href: "/reglages", ico: "⚙", label: "Réglages" },
];

export function Nav() {
  const path = usePathname();
  const vue = useSearchParams().get("vue");
  return (
    <nav className="nav">
      {LINKS.map((e) => {
        const on = e.href === "/" ? path === "/" : path.startsWith(e.href);
        return (
          <div key={e.href}>
            <Link href={e.href} className={on && !e.subs ? "on" : on ? "parent" : ""}>
              <span className="ico">{e.ico}</span>{e.label}
              {e.subs && <span className="chev">{on ? "▾" : "▸"}</span>}
            </Link>
            {/* Sous-menu déplié seulement sur la page concernée */}
            {e.subs && on && (
              <div className="nav-sub">
                {e.subs.map((s, i) => {
                  const active = vue === s.vue || (!vue && i === 0) || (!!vue && !e.subs!.some((x) => x.vue === vue) && i === 0);
                  return (
                    <Link key={s.vue} href={i === 0 ? e.href : `${e.href}?vue=${s.vue}`} className={active ? "on" : ""}>{s.label}</Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
