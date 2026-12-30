"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "◆", "Accueil"],
  ["/direct", "●", "En direct"],
  ["/progression", "↗", "Progression"],
  ["/equipement", "⚔", "Équipement"],
  ["/metiers", "✂", "Métiers"],
  ["/farm", "⛏", "Farm & or"],
  ["/rentabilite", "⚖", "Rentabilité"],
  ["/heritage", "★", "Héritage"],
  ["/actus", "✉", "Mises à jour"],
  ["/guides", "☰", "Guides"],
  ["/reglages", "⚙", "Réglages"],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav">
      {LINKS.map(([href, ico, label]) => (
        <Link key={href} href={href} className={(href === "/" ? path === "/" : path.startsWith(href)) ? "on" : ""}>
          <span className="ico">{ico}</span>{label}
        </Link>
      ))}
    </nav>
  );
}
