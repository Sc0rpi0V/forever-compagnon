import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { LiveBar } from "@/components/LiveBar";
import { Nav } from "@/components/Nav";
import { getState } from "@/lib/state";
import { profView } from "@/lib/views";
import "./globals.css";

export const metadata = { title: "Forever Compagnon", description: "Progression, conseils, métiers et farm de ton personnage WoW Forever" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Dans l'app Mac, la barre de titre est fondue dans la barre latérale (place pour les boutons de fenêtre)
  const shell = (await headers()).get("user-agent")?.includes("Electron") ? "electron" : "web";
  const s = await getState();
  const p = s.perso;
  return (
    <html lang="fr" data-shell={shell}>
      <body>
        <div className="shell">
          <aside className="side">
            <Link href="/" className="brand"><span className="brand-mark">◆</span> Forever Compagnon</Link>
            <div className="who">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.avatar && <img src={p.avatar} alt="" />}
              <div><b>{p.name}</b><span>Niveau {p.level} · {s.profile.classe}</span></div>
            </div>
            {/* useSearchParams (sous-menus) exige une frontière Suspense */}
            <Suspense fallback={<nav className="nav" />}>
              <Nav profViews={[...s.profs].sort((a, b) => ({ craft: 0, gather: 1, secondary: 2 })[a.kind] - ({ craft: 0, gather: 1, secondary: 2 })[b.kind])
                .map((p) => ({ vue: profView(p.name, p.slug), label: p.name }))} />
            </Suspense>
            <div className="side-foot">
              <span>Données : armurerie WoW Forever, addon en jeu, Wowhead, wago.tools, foreverwow.gg</span>
              {/* Crédit demandé par les conditions d'utilisation de l'API MetaForge */}
              <span>Objets : <a className="link" href="https://metaforge.app/wow-forever" target="_blank" rel="noopener">MetaForge (metaforge.app)</a></span>
              <span>Non affilié à Blizzard Entertainment</span>
            </div>
          </aside>
          <main><LiveBar />{children}</main>
        </div>
      </body>
    </html>
  );
}
