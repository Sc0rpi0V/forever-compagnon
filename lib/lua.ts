// Lecteur minimal du format SavedVariables de WoW : `NOM = { ["clé"] = valeur, valeur, -- [1] … }`
export type LuaValue = string | number | boolean | null | LuaTable;
export type LuaTable = { [k: string]: LuaValue };

export function parseSavedVariables(src: string): Record<string, LuaValue> {
  let i = 0;
  const n = src.length;
  const ws = () => {
    for (;;) {
      while (i < n && /\s/.test(src[i])) i++;
      if (src.startsWith("--", i)) {
        if (src.startsWith("--[[", i)) { const e = src.indexOf("]]", i); i = e < 0 ? n : e + 2; }
        else { const e = src.indexOf("\n", i); i = e < 0 ? n : e + 1; }
        continue;
      }
      break;
    }
  };
  const str = (): string => {
    const q = src[i++];
    let out = "";
    while (i < n && src[i] !== q) {
      if (src[i] === "\\") {
        const c = src[++i];
        if (c === "n") out += "\n";
        else if (c === "t") out += "\t";
        else if (/\d/.test(c)) { let d = ""; while (/\d/.test(src[i]) && d.length < 3) d += src[i++]; out += String.fromCharCode(+d); continue; }
        else out += c;
        i++;
      } else out += src[i++];
    }
    i++;
    return out;
  };
  const value = (): LuaValue => {
    ws();
    const c = src[i];
    if (c === "{") return table();
    if (c === '"' || c === "'") return str();
    if (src.startsWith("true", i)) { i += 4; return true; }
    if (src.startsWith("false", i)) { i += 5; return false; }
    if (src.startsWith("nil", i)) { i += 3; return null; }
    const m = /^-?(?:0x[0-9a-f]+|\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|inf|nan)/i.exec(src.slice(i, i + 40));
    if (!m) throw new Error(`Lua illisible vers le caractère ${i}`);
    i += m[0].length;
    return Number(m[0]);
  };
  const table = (): LuaTable => {
    i++; // {
    const t: LuaTable = {};
    let idx = 1;
    for (;;) {
      ws();
      if (src[i] === "}") { i++; return t; }
      if (src[i] === "[") {
        i++;
        const k = value();
        ws(); i++; // ]
        ws(); i++; // =
        t[String(k)] = value();
      } else {
        const m = /^[A-Za-z_]\w*\s*=(?!=)/.exec(src.slice(i, i + 80));
        if (m) { const k = m[0].replace(/\s*=$/, ""); i += m[0].length; t[k] = value(); }
        else t[String(idx++)] = value();
      }
      ws();
      if (src[i] === "," || src[i] === ";") i++;
    }
  };
  const out: Record<string, LuaValue> = {};
  for (;;) {
    ws();
    if (i >= n) break;
    const m = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 200));
    if (!m) break;
    i += m[0].length;
    ws();
    if (src[i] !== "=") break;
    i++;
    out[m[0]] = value();
  }
  return out;
}

// Les tableaux Lua deviennent des objets {"1":…, "2":…} : on les remet en listes.
// WoW écrit les trous d'un tableau en `nil, -- [4]` : on les retire pour ne jamais lire un élément vide.
export function list<T = LuaValue>(t: LuaValue | undefined): T[] {
  if (!t || typeof t !== "object") return [];
  return Object.keys(t).filter((k) => /^\d+$/.test(k)).sort((a, b) => +a - +b)
    .map((k) => (t as LuaTable)[k]).filter((v) => v !== null && v !== undefined) as T[];
}
