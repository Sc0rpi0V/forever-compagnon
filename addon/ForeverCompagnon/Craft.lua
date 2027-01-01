-- Forever Compagnon : rentabilité des crafts en jeu (formules du classeur « Calculateur_craft_WoW »).
-- Aucune base de prix embarquée : on lit NaowhForever (flux quotidien de tous les HV Forever + tes scans)
-- ou, à défaut, Auctionator. Seuls les prix d'achat marchand des fournitures (fil, sel, teintures…) sont ici.
-- Lecture seule : le panneau affiche des chiffres, il n'achète, ne vend et ne crafte rien.

local CALLER = "ForeverCompagnon"

-- Prix d'achat marchand (cuivre), extraits des données du client (wago.tools, build 1.60.1.71619)
local VENDOR = {
  [2320] = 10, [2321] = 100, [4291] = 500, [8343] = 2000, [14341] = 5000, [4289] = 50,
  [2324] = 25, [2325] = 1000, [4340] = 350, [4341] = 500, [4342] = 2500, [2604] = 50, [2605] = 100,
  [6260] = 50, [6261] = 1000, [10290] = 2500, [3371] = 20, [3372] = 200, [8925] = 2500, [18256] = 30000,
  [2678] = 10, [2692] = 40, [3713] = 160, [159] = 25, [1179] = 125, [2880] = 100, [3466] = 2000, [3857] = 500,
}

local function commission()
  return (ForeverCompagnonDB and ForeverCompagnonDB.commission) or 0.05
end

-- Prix HV d'un objet : NaowhForever, puis Auctionator ; nil si inconnu
local function ahPrice(id)
  local n = _G.NaowhForever
  if n and type(n.AuctionPrice) == "function" then
    local ok, p = pcall(n.AuctionPrice, id)
    if ok and type(p) == "number" and p > 0 then return p, "Naowh" end
  end
  local a = _G.Auctionator and Auctionator.API and Auctionator.API.v1
  if a and a.GetAuctionPriceByItemID then
    local ok, p = pcall(a.GetAuctionPriceByItemID, CALLER, id)
    if ok and type(p) == "number" and p > 0 then return p, "Auctionator" end
  end
  return nil
end

-- Prix d'achat d'un composant : marchand s'il en vend, sinon HV
local function buyPrice(id)
  if VENDOR[id] then return VENDOR[id], true end
  local a = _G.Auctionator and Auctionator.API and Auctionator.API.v1
  if a and a.GetVendorPriceByItemID then
    local ok, p = pcall(a.GetVendorPriceByItemID, CALLER, id)
    -- Auctionator mémorise les prix des marchands visités ; on ne garde que les objets sans prix HV
    if ok and type(p) == "number" and p > 0 and not ahPrice(id) then return p, true end
  end
  return ahPrice(id), false
end

local function itemName(id)
  local name = C_Item and C_Item.GetItemNameByID and C_Item.GetItemNameByID(id)
  if not name and GetItemInfo then name = GetItemInfo(id) end
  return name or ("Objet " .. id)
end

local function vendorSell(id)
  if not GetItemInfo then return 0 end
  local sell = select(11, GetItemInfo(id))
  return sell or 0
end

-- Une ligne du classement : mêmes colonnes que l'onglet Rentabilite du classeur
local function evaluate(r)
  local c = commission()
  local cost, compNet, missing = 0, 0, nil
  for _, m in ipairs(r.mats or {}) do
    local p, vendor = buyPrice(m.id)
    if not p then missing = true else
      cost = cost + p * m.n
      if not vendor then compNet = compNet + p * m.n * (1 - c) end
    end
  end
  local sale, src = nil, nil
  if r.item then sale, src = ahPrice(r.item) end
  local viaAh = sale ~= nil
  if not sale and r.item then sale = vendorSell(r.item); src = "marchand"; if sale == 0 then sale = nil end end
  local row = { r = r, cost = (not missing) and cost or nil, sale = sale, src = src }
  if sale and not missing then
    row.net = sale * (r.qty or 1) * (viaAh and (1 - c) or 1)
    row.gain = row.net - compNet
    row.profit = row.net - cost
    row.roi = cost > 0 and row.profit / cost or nil
  end
  return row
end

-- ---------- Fenêtre ----------
local frame, rows, current
local ROWS, ROW_H = 16, 20
local DIFF = { [0] = "|cffff8040", [1] = "|cffffff00", [2] = "|cff40bf40", [3] = "|cff808080" }

local function coins(v)
  if not v then return "|cff808080?|r" end
  local neg = v < 0
  v = math.floor(math.abs(v) + 0.5)
  local s = GetCoinTextureString and GetCoinTextureString(v) or tostring(v)
  return neg and ("|cffe5675c−|r" .. s) or s
end

local function profData()
  local c = ForeverCompagnonDB and ForeverCompagnonDB.chars
  local guid = UnitGUID and UnitGUID("player")
  local me = c and guid and c[guid]
  return me and me.recipes or {}
end

local function refresh()
  if not frame or not frame:IsShown() then return end
  local recipes = profData()
  local names = {}
  for prof in pairs(recipes) do names[#names + 1] = prof end
  table.sort(names)
  if not current or not recipes[current] then current = names[1] end
  frame.prof:SetText(current and (current .. "  |cff808080(clic : métier suivant)|r") or "Ouvre ton métier une fois pour lire tes recettes")
  local list = {}
  for _, r in ipairs(current and recipes[current].list or {}) do
    if r.mats and #r.mats > 0 then list[#list + 1] = evaluate(r) end
  end
  table.sort(list, function(a, b) return (a.gain or -1e12) > (b.gain or -1e12) end)
  frame.list = list
  local offset = FauxScrollFrame_GetOffset(frame.scroll)
  for i = 1, ROWS do
    local row, e = rows[i], list[i + offset]
    if e then
      row.e = e
      row.name:SetText((DIFF[e.r.diff] or "") .. (e.r.name or "?") .. "|r")
      row.cost:SetText(coins(e.cost))
      row.sale:SetText(coins(e.sale))
      row.gain:SetText(e.gain and coins(e.gain) or "|cff808080–|r")
      row.roi:SetText(e.roi and string.format("%d %%", e.roi * 100) or "")
      row.dec:SetText(not e.gain and "|cff808080prix ?|r" or e.gain > 0 and "|cff63c174CRAFTER|r" or e.gain < 0 and "|cffe5a45cVENDRE COMPO.|r" or "ÉQUIVALENT")
      row:Show()
    else
      row.e = nil
      row:Hide()
    end
  end
  FauxScrollFrame_Update(frame.scroll, #list, ROWS, ROW_H)
  local src = (_G.NaowhForever and _G.NaowhForever.AuctionPrice) and "NaowhForever" or (_G.Auctionator and "Auctionator") or "aucune (installe NaowhForever ou Auctionator)"
  frame.foot:SetText(string.format("Prix HV : %s · commission %d %% (/fc commission 5) · fil, sel, teintures au prix marchand", src, commission() * 100))
end

local function header(parent, text, x, w, justify)
  local fs = parent:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  fs:SetPoint("TOPLEFT", x, -58)
  fs:SetWidth(w)
  fs:SetJustifyH(justify or "RIGHT")
  fs:SetText(text)
end

local COLS = { { "name", 12, 190, "LEFT" }, { "cost", 206, 78 }, { "sale", 288, 78 }, { "gain", 370, 86 }, { "roi", 460, 44 }, { "dec", 508, 92, "LEFT" } }

local function build()
  frame = CreateFrame("Frame", "ForeverCompagnonCraftFrame", UIParent, "BasicFrameTemplateWithInset")
  frame:SetSize(620, 80 + ROWS * ROW_H + 30)
  frame:SetPoint("CENTER")
  frame:SetMovable(true)
  frame:EnableMouse(true)
  frame:RegisterForDrag("LeftButton")
  frame:SetScript("OnDragStart", frame.StartMoving)
  frame:SetScript("OnDragStop", frame.StopMovingOrSizing)
  frame:SetFrameStrata("HIGH")
  tinsert(UISpecialFrames, "ForeverCompagnonCraftFrame") -- Échap ferme la fenêtre
  -- Le titre du modèle s'appelle TitleText ou TitleContainer.TitleText selon les versions du client
  local title = frame.TitleText or (frame.TitleContainer and frame.TitleContainer.TitleText)
  if not title then
    title = frame:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    title:SetPoint("TOP", 0, -5)
  end
  title:SetText("Forever Compagnon — Rentabilité des crafts")

  local profBtn = CreateFrame("Button", nil, frame)
  profBtn:SetPoint("TOPLEFT", 14, -30)
  profBtn:SetSize(580, 18)
  frame.prof = profBtn:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  frame.prof:SetPoint("LEFT")
  profBtn:SetScript("OnClick", function()
    local names = {}
    for prof in pairs(profData()) do names[#names + 1] = prof end
    table.sort(names)
    for i, n in ipairs(names) do if n == current then current = names[i % #names + 1] break end end
    refresh()
  end)

  header(frame, "Recette", 12, 190, "LEFT"); header(frame, "Coût", 206, 78); header(frame, "Prix HV", 288, 78)
  header(frame, "Gain vs compo.", 370, 86); header(frame, "ROI", 460, 44); header(frame, "Décision", 508, 92, "LEFT")

  frame.scroll = CreateFrame("ScrollFrame", "ForeverCompagnonCraftScroll", frame, "FauxScrollFrameTemplate")
  frame.scroll:SetPoint("TOPLEFT", 8, -74)
  frame.scroll:SetPoint("BOTTOMRIGHT", -30, 30)
  frame.scroll:SetScript("OnVerticalScroll", function(self, delta) FauxScrollFrame_OnVerticalScroll(self, delta, ROW_H, refresh) end)

  rows = {}
  for i = 1, ROWS do
    local row = CreateFrame("Button", nil, frame)
    row:SetSize(590, ROW_H)
    row:SetPoint("TOPLEFT", 8, -74 - (i - 1) * ROW_H)
    row:SetHighlightTexture("Interface\\QuestFrame\\UI-QuestTitleHighlight", "ADD")
    for _, col in ipairs(COLS) do
      local fs = row:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
      fs:SetPoint("LEFT", col[2] - 8, 0)
      fs:SetWidth(col[3])
      fs:SetJustifyH(col[4] or "RIGHT")
      fs:SetWordWrap(false)
      row[col[1]] = fs
    end
    -- Infobulle : détail des composants et de la revente
    row:SetScript("OnEnter", function(self)
      local e = self.e
      if not e then return end
      GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
      GameTooltip:AddLine(e.r.name)
      for _, m in ipairs(e.r.mats or {}) do
        local p, vendor = buyPrice(m.id)
        GameTooltip:AddDoubleLine(string.format("%d × %s%s", m.n, itemName(m.id), vendor and " (marchand)" or ""), coins(p and p * m.n), 1, 1, 1, 1, 1, 1)
      end
      GameTooltip:AddLine(" ")
      GameTooltip:AddDoubleLine("Vente (" .. (e.src or "?") .. ")", coins(e.sale), 1, 0.82, 0)
      if e.net then GameTooltip:AddDoubleLine("Vente nette", coins(e.net), 1, 0.82, 0) end
      if e.profit then GameTooltip:AddDoubleLine("Bénéfice si tu achètes tout", coins(e.profit), 1, 0.82, 0) end
      GameTooltip:Show()
    end)
    row:SetScript("OnLeave", function() GameTooltip:Hide() end)
    rows[i] = row
  end

  frame.foot = frame:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  frame.foot:SetPoint("BOTTOMLEFT", 14, 10)
  frame:SetScript("OnShow", refresh)
  frame:Hide()
end

local function toggle()
  if not frame then build() end
  if frame:IsShown() then frame:Hide() else frame:Show() end
end

-- Bouton « Rentabilité » sur la fenêtre de métier (ProfessionsFrame ou TradeSkillFrame selon le client)
local attached
local function attach()
  if attached then return end
  local host = _G.ProfessionsFrame or _G.TradeSkillFrame
  if not host then return end
  local b = CreateFrame("Button", nil, host, "UIPanelButtonTemplate")
  b:SetSize(110, 22)
  b:SetText("Rentabilité")
  b:SetPoint("TOPRIGHT", host, "TOPRIGHT", -60, -28)
  b:SetFrameStrata("HIGH")
  b:SetScript("OnClick", function()
    local base = C_TradeSkillUI and C_TradeSkillUI.GetBaseProfessionInfo and C_TradeSkillUI.GetBaseProfessionInfo()
    if base and base.professionName then current = base.professionName end
    C_Timer.After(1.2, function() if not frame or not frame:IsShown() then toggle() else refresh() end end)
  end)
  attached = true
end

local ev = CreateFrame("Frame")
ev:RegisterEvent("TRADE_SKILL_SHOW")
ev:RegisterEvent("TRADE_SKILL_LIST_UPDATE")
ev:SetScript("OnEvent", function()
  pcall(attach)
  if frame and frame:IsShown() then C_Timer.After(1.2, refresh) end
end)

-- Point d'entrée pour /fc craft et /fc commission (voir ForeverCompagnon.lua)
ForeverCompagnonCraft = {
  Toggle = toggle,
  SetCommission = function(pct)
    ForeverCompagnonDB.commission = math.max(0, math.min(0.5, pct / 100))
    refresh()
  end,
}
