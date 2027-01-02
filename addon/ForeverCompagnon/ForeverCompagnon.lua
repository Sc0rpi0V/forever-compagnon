-- Forever Compagnon : photographie du personnage lue par l'app Mac.
-- WoW n'écrit les SavedVariables sur le disque qu'à la déconnexion ou après /reload.
-- Lecture seule : l'addon ne fait que lire l'état du personnage, il n'agit jamais en jeu.

ForeverCompagnonDB = ForeverCompagnonDB or {}
local VERSION = 3
local HISTORY_MAX = 3000

local function now() return time() end

local function realmName()
  local r = GetRealmName and GetRealmName() or ""
  if (not r or r == "") and GetNormalizedRealmName then r = GetNormalizedRealmName() or "" end
  return r or ""
end

-- Clé stable : le GUID du personnage (le nom du royaume revient vide sur Forever)
local function charKey()
  local guid = UnitGUID and UnitGUID("player")
  if guid and guid ~= "" then return guid end
  return realmName() .. "|" .. (UnitName("player") or "?")
end

local function char()
  ForeverCompagnonDB.v = VERSION
  ForeverCompagnonDB.chars = ForeverCompagnonDB.chars or {}
  local k = charKey()
  local c = ForeverCompagnonDB.chars[k]
  if not c then
    c = {}
    -- Reprend l'entrée d'une ancienne version (clé "royaume|nom") : historique, recettes, banque
    local me = UnitName("player")
    for oldKey, old in pairs(ForeverCompagnonDB.chars) do
      if type(old) == "table" and old.name == me and not old.guid then
        for field, value in pairs(old) do c[field] = value end
        ForeverCompagnonDB.chars[oldKey] = nil
        break
      end
    end
    ForeverCompagnonDB.chars[k] = c
  end
  c.guid = UnitGUID and UnitGUID("player") or c.guid
  return c
end

local function itemId(link)
  return link and tonumber(link:match("item:(%d+)")) or nil
end

-- ---------- Identité, XP, or, position ----------
local function readCore(c)
  local name = UnitName("player")
  if not name or name == "" or (UnitXPMax("player") or 0) == 0 and (UnitLevel("player") or 0) < 60 then
    return -- le jeu ne renvoie plus rien (déconnexion, écran de chargement) : on garde la dernière lecture
  end
  local _, classToken = UnitClass("player")
  local _, raceToken = UnitRace("player")
  c.name = name
  c.realm = realmName()
  c.faction = UnitFactionGroup("player")
  c.class = classToken
  c.race = raceToken
  c.level = UnitLevel("player")
  c.xp = UnitXP("player")
  c.xpMax = UnitXPMax("player")
  c.rested = GetXPExhaustion() or 0
  c.money = GetMoney()
  c.zone = GetRealZoneText()
  c.subzone = GetSubZoneText()
  c.guild = GetGuildInfo("player")
  if C_Map and C_Map.GetBestMapForUnit then
    local map = C_Map.GetBestMapForUnit("player")
    c.mapId = map
    local pos = map and C_Map.GetPlayerMapPosition and C_Map.GetPlayerMapPosition(map, "player")
    if pos then
      local x, y = pos:GetXY()
      c.x, c.y = x and math.floor(x * 1000) / 10, y and math.floor(y * 1000) / 10
    end
  end
  c.updated = now()
end

-- ---------- Métiers et compétences ----------
local function readSkills(c)
  local profs = {}
  if GetProfessions and GetProfessionInfo then
    local list = { GetProfessions() }
    for i = 1, 6 do
      local idx = list[i]
      if idx then
        local name, _, rank, maxRank, _, _, line, bonus = GetProfessionInfo(idx)
        if name then profs[#profs + 1] = { name = name, rank = rank, max = maxRank, line = line, bonus = bonus } end
      end
    end
  end
  local skills = {}
  if GetNumSkillLines and GetSkillLineInfo then
    for i = 1, GetNumSkillLines() do
      local name, isHeader, _, rank, _, bonus, max = GetSkillLineInfo(i)
      if name and not isHeader then skills[#skills + 1] = { name = name, rank = rank, max = max, bonus = bonus } end
    end
  end
  if #profs == 0 then profs = skills end
  if #profs == 0 then return end -- lecture vide (déconnexion) : on garde la précédente
  c.professions = profs
  c.skills = skills
end

-- ---------- Équipement ----------
local function readGear(c)
  local gear = {}
  for slot = 1, 19 do
    local link = GetInventoryItemLink("player", slot)
    if link then gear[slot] = { id = itemId(link), link = link } end
  end
  c.gear = gear
end

-- ---------- Sacs et banque (compte par objet) ----------
local function readBags(ids)
  local counts, free, total = {}, 0, 0
  if not (C_Container and C_Container.GetContainerNumSlots) then return counts, 0, 0 end
  for _, bag in ipairs(ids) do
    local n = C_Container.GetContainerNumSlots(bag) or 0
    total = total + n
    for slot = 1, n do
      local info = C_Container.GetContainerItemInfo(bag, slot)
      if info and info.itemID then
        counts[info.itemID] = (counts[info.itemID] or 0) + (info.stackCount or 1)
      else
        free = free + 1
      end
    end
  end
  return counts, free, total
end

local function readInventory(c)
  local bags, free, total = readBags({ 0, 1, 2, 3, 4 })
  if total == 0 then return end -- sacs illisibles (déconnexion) : on garde la dernière lecture
  c.bags, c.bagFree, c.bagSlots = bags, free, total
  c.bagsUpdated = now()
end

local function readBank(c)
  local ids = { -1 }
  for b = 5, 11 do ids[#ids + 1] = b end
  c.bank = readBags(ids)
  c.bankUpdated = now()
end

-- ---------- Quêtes ----------
local function readQuests(c)
  local out = {}
  if C_QuestLog and C_QuestLog.GetNumQuestLogEntries then
    for i = 1, C_QuestLog.GetNumQuestLogEntries() do
      local info = C_QuestLog.GetInfo(i)
      if info and not info.isHeader and info.questID then
        out[#out + 1] = { id = info.questID, title = info.title, level = info.level,
          done = C_QuestLog.IsComplete and C_QuestLog.IsComplete(info.questID) or false }
      end
    end
  elseif GetNumQuestLogEntries then
    for i = 1, GetNumQuestLogEntries() do
      local title, level, _, isHeader, _, isComplete, _, questID = GetQuestLogTitle(i)
      if title and not isHeader then out[#out + 1] = { id = questID, title = title, level = level, done = isComplete == 1 } end
    end
  end
  c.quests = out
end

-- ---------- Réputations ----------
local function readReps(c)
  local out = {}
  if C_Reputation and C_Reputation.GetNumFactions and C_Reputation.GetFactionDataByIndex then
    for i = 1, C_Reputation.GetNumFactions() do
      local f = C_Reputation.GetFactionDataByIndex(i)
      if f and f.name and not f.isHeader then
        out[#out + 1] = { id = f.factionID, name = f.name, reaction = f.reaction,
          value = f.currentStanding, min = f.currentReactionThreshold, max = f.nextReactionThreshold }
      end
    end
  elseif GetNumFactions then
    for i = 1, GetNumFactions() do
      local name, _, reaction, minV, maxV, value, _, _, isHeader, _, _, _, _, factionID = GetFactionInfo(i)
      if name and not isHeader then
        out[#out + 1] = { id = factionID, name = name, reaction = reaction, value = value, min = minV, max = maxV }
      end
    end
  end
  c.reps = out
end

-- ---------- Recettes (quand la fenêtre de métier est ouverte) ----------
local function readRecipes(c)
  if not (C_TradeSkillUI and C_TradeSkillUI.GetAllRecipeIDs) then return end
  if C_TradeSkillUI.IsTradeSkillLinked and C_TradeSkillUI.IsTradeSkillLinked() then return end
  if C_TradeSkillUI.IsNPCCrafting and C_TradeSkillUI.IsNPCCrafting() then return end
  local base = C_TradeSkillUI.GetBaseProfessionInfo and C_TradeSkillUI.GetBaseProfessionInfo()
  local prof = base and base.professionName
  if not prof or prof == "" then return end
  local list = {}
  for _, id in ipairs(C_TradeSkillUI.GetAllRecipeIDs() or {}) do
    local info = C_TradeSkillUI.GetRecipeInfo(id)
    if info and info.learned then
      local r = { id = id, name = info.name, diff = info.relativeDifficulty, n = info.numAvailable or 0 }
      -- Objet créé et composants (pour le calculateur de rentabilité de l'app)
      local okOut, out = pcall(C_TradeSkillUI.GetRecipeOutputItemData, id)
      if okOut and type(out) == "table" then r.item = out.itemID end
      if not r.item and C_TradeSkillUI.GetRecipeLink then r.item = itemId(C_TradeSkillUI.GetRecipeItemLink and C_TradeSkillUI.GetRecipeItemLink(id)) end
      local okS, sch = pcall(C_TradeSkillUI.GetRecipeSchematic, id, false)
      if okS and type(sch) == "table" then
        r.qty = sch.quantityMin
        local mats = {}
        for _, slot in ipairs(sch.reagentSlotSchematics or {}) do
          local first = slot.reagents and slot.reagents[1]
          if first and first.itemID then mats[#mats + 1] = { id = first.itemID, n = slot.quantityRequired or 1 } end
        end
        if #mats > 0 then r.mats = mats end
      end
      list[#list + 1] = r
    end
  end
  if #list == 0 then return end
  c.recipes = c.recipes or {}
  c.recipes[prof] = { t = now(), skill = base.skillLevel, max = base.maxSkillLevel, list = list }
end

-- ---------- Historique (pour les courbes de progression) ----------
local function profSig(c)
  local t = {}
  for _, p in ipairs(c.professions or {}) do t[p.name] = p.rank end
  return t
end

local function pushHistory(c, reason)
  c.history = c.history or {}
  local last = c.history[#c.history]
  local profs = profSig(c)
  local changed = not last or last.lvl ~= c.level or last.xp ~= c.xp or last.money ~= c.money
  if not changed and last then
    for k, v in pairs(profs) do if (last.p or {})[k] ~= v then changed = true break end end
  end
  if not changed then return end
  c.history[#c.history + 1] = { t = now(), lvl = c.level, xp = c.xp, xpMax = c.xpMax, money = c.money, p = profs, why = reason }
  while #c.history > HISTORY_MAX do table.remove(c.history, 1) end
end

-- ---------- Temps de jeu (quand le joueur tape /played) ----------
local function onPlayed(c, total, level)
  c.played, c.playedLevel, c.playedAt = total, level, now()
end

-- ---------- Textes du jeu (localisés) : l'app s'en sert pour lire le journal de discussion en direct ----------
local STRINGS = { "LOOT_ITEM_SELF", "LOOT_ITEM_SELF_MULTIPLE", "LOOT_ITEM_PUSHED_SELF", "LOOT_ITEM_PUSHED_SELF_MULTIPLE",
  "LOOT_ITEM_CREATED_SELF", "LOOT_ITEM_CREATED_SELF_MULTIPLE", "YOU_LOOT_MONEY", "LOOT_MONEY_SPLIT",
  "COMBATLOG_XPGAIN_FIRSTPERSON", "COMBATLOG_XPGAIN_FIRSTPERSON_UNNAMED", "COMBATLOG_XPGAIN_EXHAUSTION1",
  "SKILL_RANK_UP", "ERR_QUEST_COMPLETE_S", "ERR_QUEST_REWARD_EXP_I", "ERR_QUEST_REWARD_MONEY_S", "TRADESKILL_LOG_FIRSTPERSON",
  "GOLD_AMOUNT", "SILVER_AMOUNT", "COPPER_AMOUNT", "LEVEL_UP", "ERR_ZONE_EXPLORED", "ERR_ZONE_EXPLORED_XP" }
local function saveStrings()
  local t = {}
  for _, k in ipairs(STRINGS) do if type(_G[k]) == "string" then t[k] = _G[k] end end
  ForeverCompagnonDB.strings = t
  ForeverCompagnonDB.locale = GetLocale()
end

-- Journal de discussion (Logs/WoWChatLog.txt) : c'est ce qui permet le suivi en direct.
-- WoW l'écrit par paquets (et toujours au /reload) : on le ferme puis le rouvre toutes les 15 s pour forcer l'écriture.
-- On ne se fie jamais à LoggingChat() : au lancement du jeu il peut répondre « actif » alors que le fichier est fermé.
local FLUSH_EVERY = 15
local flusher
-- Journal de combat (Logs/WoWCombatLog.txt) : WoW l'écrit en continu (c'est lui que lisent les outils de logs en direct).
-- Il ne contient ni XP ni butin, mais chaque mob tué : l'app s'en sert pour le suivi en temps réel.
local function combatLogging()
  if ForeverCompagnonDB.liveOff or not LoggingCombat then return end
  if not LoggingCombat() then LoggingCombat(true) end
end
local function reopen()
  if ForeverCompagnonDB.liveOff or not LoggingChat then return end
  combatLogging() -- un autre addon a pu le couper (changement de zone, instance…)
  LoggingChat(false)
  -- Réouverture juste après (image suivante) : c'est la fermeture qui force l'écriture sur le disque
  C_Timer.After(0.1, function() if not ForeverCompagnonDB.liveOff then LoggingChat(true) end end)
end
local function liveLogging()
  if ForeverCompagnonDB.liveOff or not LoggingChat then return end
  LoggingChat(true)
  combatLogging()
  if not flusher and C_Timer and C_Timer.NewTicker then flusher = C_Timer.NewTicker(FLUSH_EVERY, reopen) end
end

local function rememberXp(c)
  c.xpByLevel = c.xpByLevel or {}
  if c.level and c.xpMax and c.xpMax > 0 then c.xpByLevel[c.level] = c.xpMax end
end

-- ---------- Vérification des objets proposés par l'app (liste dans Items.lua) ----------
-- Chaque objet est demandé au serveur : son vrai nom français est noté, ou « introuvable » s'il n'existe pas dans le jeu.
-- 10 objets toutes les 0,2 s pour ne pas charger le jeu ; les résultats sont sauvegardés au prochain /reload ou à la déconnexion.
local CHECK_BATCH, CHECK_TICK, CHECK_WAIT = 10, 0.2, 30
local function checkItems()
  local list = ForeverCompagnonCheck
  if type(list) ~= "table" or #list == 0 or not C_Item then return end
  ForeverCompagnonDB.items = ForeverCompagnonDB.items or {}
  local db = ForeverCompagnonDB.items
  local getInfo = C_Item.GetItemInfo or GetItemInfo
  local exists = C_Item.DoesItemExistByID
  local asked, i = {}, 0
  local ticker
  ticker = C_Timer.NewTicker(CHECK_TICK, function()
    for _ = 1, CHECK_BATCH do
      i = i + 1
      local id = list[i]
      if not id then
        ticker:Cancel()
        -- Sans réponse du serveur après 30 s : l'objet n'existe pas dans le jeu (ou plus)
        C_Timer.After(CHECK_WAIT, function()
          for _, pid in ipairs(asked) do if not db[pid] then db[pid] = { x = 1, t = time() } end end
        end)
        return
      end
      if exists and not exists(id) then
        db[id] = { x = 1, t = time() }
      elseif Item and Item.CreateFromItemID then
        asked[#asked + 1] = id
        Item:CreateFromItemID(id):ContinueOnItemLoad(function()
          local name, _, quality, ilvl, reqLevel = getInfo(id)
          if name then db[id] = { n = name, q = quality, il = ilvl, rl = reqLevel, t = time() } end
        end)
      end
    end
  end)
end

-- ---------- Événements ----------
local f = CreateFrame("Frame")
local pending = {}
local function later(key, delay, fn)
  if pending[key] then return end
  pending[key] = true
  C_Timer.After(delay, function() pending[key] = nil; fn() end)
end

-- ---------- Talents ----------
-- Points par arbre (dans l'ordre du jeu : 1er, 2e, 3e arbre de la classe) et talents pris, pour adapter l'équipement proposé.
-- Les retours de GetTalentTabInfo / GetTalentInfo diffèrent selon les versions du client : on prend la 1re chaîne pour le nom.
local function firstString(...)
  for i = 1, select("#", ...) do local v = select(i, ...); if type(v) == "string" and v ~= "" then return v end end
end
-- Client Forever : talents du système moderne (C_ClassTalents / C_Traits, vérifié par le diagnostic du 02/01).
-- On note chaque talent pris (sort, rang, position dans l'arbre, arbre) : l'app regroupe ensuite par arbre
-- (un arbre par onglet, ou colonnes de la grille si tout est dans un seul arbre).
local function spellName(id)
  if C_Spell and C_Spell.GetSpellName then return C_Spell.GetSpellName(id) end
  if GetSpellInfo then return (GetSpellInfo(id)) end
end
local function readTraits(c)
  if not (C_ClassTalents and C_ClassTalents.GetActiveConfigID and C_Traits and C_Traits.GetConfigInfo) then return false end
  local configID = C_ClassTalents.GetActiveConfigID()
  local info = configID and C_Traits.GetConfigInfo(configID)
  if not info or not info.treeIDs then return false end
  local list, total = {}, 0
  for ti, treeID in ipairs(info.treeIDs) do
    for _, nodeID in ipairs(C_Traits.GetTreeNodes(treeID) or {}) do
      local ni = C_Traits.GetNodeInfo(configID, nodeID)
      local rank = ni and (ni.ranksPurchased or ni.currentRank) or 0
      if ni and rank > 0 then
        local entryID = (ni.activeEntry and ni.activeEntry.entryID) or (ni.entryIDs and ni.entryIDs[1])
        local ei = entryID and C_Traits.GetEntryInfo(configID, entryID)
        local di = ei and ei.definitionID and C_Traits.GetDefinitionInfo(ei.definitionID)
        local spell = di and (di.spellID or di.overriddenSpellID)
        list[#list + 1] = { s = spell, n = spell and spellName(spell) or nil, r = rank, x = ni.posX, y = ni.posY,
          tree = treeID, ti = ti, sub = ni.subTreeID }
        total = total + rank
      end
    end
  end
  if total == 0 and c.traits then return true end
  c.traits = { config = configID, trees = #info.treeIDs, total = total, list = list, t = time() }
  return true
end

local function readTalents(c)
  if readTraits(c) then return end
  if not GetNumTalentTabs or not GetNumTalents or not GetTalentInfo then return end
  local tabs, total = {}, 0
  for tab = 1, GetNumTalentTabs() do
    local t = { name = GetTalentTabInfo and firstString(GetTalentTabInfo(tab)) or ("Arbre " .. tab), points = 0, list = {} }
    for i = 1, GetNumTalents(tab) do
      local name, _, _, _, rank = GetTalentInfo(tab, i)
      if type(name) == "string" and type(rank) == "number" and rank > 0 then
        t.points = t.points + rank
        t.list[#t.list + 1] = { n = name, r = rank }
      end
    end
    total = total + t.points
    tabs[tab] = t
  end
  -- Lecture vide (déconnexion, personnage sans points) : on garde la précédente si elle existait
  if total == 0 and c.talents then return end
  c.talents = tabs
end

-- ---------- Diagnostic des fonctions de talents ----------
-- Le client Forever mélange fonctions Classic et modernes : on note ce qui existe et ce que le jeu répond,
-- pour que l'app sache lire les talents (ForeverCompagnonDB.probe, lu par l'app après /reload).
local function dump(...)
  local out = {}
  for i = 1, math.min(select("#", ...), 12) do local v = select(i, ...); out[i] = tostring(v) end
  return table.concat(out, " | ")
end
local function probe()
  local p = { t = time() }
  for _, fn in ipairs({ "GetNumTalentTabs", "GetTalentTabInfo", "GetNumTalents", "GetTalentInfo", "GetActiveTalentGroup",
    "GetSpecialization", "GetSpecializationInfo", "UnitCharacterPoints", "GetUnspentTalentPoints", "IsPlayerSpell", "IsSpellKnown" }) do
    p[fn] = _G[fn] ~= nil
  end
  for _, ns in ipairs({ "C_ClassTalents", "C_Traits", "C_SpecializationInfo", "C_Talent", "C_TalentTree" }) do
    if type(_G[ns]) == "table" then
      local names = {}
      for k in pairs(_G[ns]) do names[#names + 1] = k end
      table.sort(names)
      p[ns] = table.concat(names, ",")
    end
  end
  local function try(key, f, ...) local r = { pcall(f, ...) }; p[key] = (r[1] and "ok: " or "err: ") .. dump(select(2, unpack(r))) end
  if GetNumTalentTabs then try("tabs", GetNumTalentTabs) end
  if GetTalentTabInfo then try("tab1", GetTalentTabInfo, 1); try("tab1b", GetTalentTabInfo, 1, false, false, 1) end
  if GetNumTalents then try("n1", GetNumTalents, 1) end
  if GetTalentInfo then try("t11", GetTalentInfo, 1, 1); try("t11b", GetTalentInfo, 1, 1, false, false, 1) end
  if UnitCharacterPoints then try("cp", UnitCharacterPoints, "player") end
  if GetSpecialization then try("spec", GetSpecialization) end
  if C_SpecializationInfo and C_SpecializationInfo.GetSpecialization then try("spec2", C_SpecializationInfo.GetSpecialization) end
  ForeverCompagnonDB.probe = p
end

-- ---------- Armes et armures maîtrisées ----------
-- Sorts de maîtrise (identiques sur tous les clients) : l'app ne propose que ce que le personnage sait porter.
local PROFICIENCY = {
  bow = 264, gun = 266, crossbow = 5011, thrown = 2567, wand = 5009,
  axe1 = 196, axe2 = 197, mace1 = 198, mace2 = 199, polearm = 200, sword1 = 201, sword2 = 202,
  staff = 227, dagger = 1180, fist = 15590,
  cloth = 9078, leather = 9077, mail = 8737, plate = 750, shield = 9116,
}
local function readProficiencies(c)
  local known = IsPlayerSpell or IsSpellKnown
  if not known then return end
  local out, n = {}, 0
  for k, id in pairs(PROFICIENCY) do
    local ok, v = pcall(known, id)
    if ok and v then out[k] = true; n = n + 1 end
  end
  if n > 0 then c.proficiencies = out end -- lecture vide (chargement) : on garde la précédente
end

local function full(reason)
  local c = char()
  readCore(c); readSkills(c); readGear(c); readInventory(c); readQuests(c); readReps(c)
  pcall(readTalents, c); pcall(readProficiencies, c); pcall(probe)
  rememberXp(c)
  pushHistory(c, reason)
end

f:SetScript("OnEvent", function(_, event, ...)
  if event == "PLAYER_ENTERING_WORLD" then
    -- Journal rallumé tout de suite et indépendamment du reste : une erreur ailleurs ne doit pas couper le direct
    pcall(liveLogging)
    later("full", 3, function() pcall(liveLogging); saveStrings(); full("login") end)
    later("items", 8, function() pcall(checkItems) end)
  elseif event == "PLAYER_LOGOUT" then
    -- Rien à relire : à la déconnexion le jeu renvoie or, XP, métiers et sacs vides.
    -- Les événements de la session ont déjà tenu les données à jour.
  elseif event == "PLAYER_LEVEL_UP" then
    later("lvl", 1, function() full("level") end)
  elseif event == "SKILL_LINES_CHANGED" or event == "CHAT_MSG_SKILL" then
    later("skill", 1, function() local c = char(); readCore(c); readSkills(c); pushHistory(c, "skill") end)
  elseif event == "PLAYER_MONEY" or event == "PLAYER_XP_UPDATE" or event == "ZONE_CHANGED_NEW_AREA" then
    later("core", 5, function() readCore(char()) end)
  elseif event == "BAG_UPDATE_DELAYED" then
    later("bags", 2, function() readInventory(char()) end)
  elseif event == "PLAYER_EQUIPMENT_CHANGED" then
    later("gear", 1, function() readGear(char()) end)
  elseif event == "QUEST_LOG_UPDATE" then
    later("quests", 5, function() readQuests(char()) end)
  elseif event == "UPDATE_FACTION" then
    later("reps", 5, function() readReps(char()) end)
  elseif event == "BANKFRAME_OPENED" or event == "PLAYERBANKSLOTS_CHANGED" then
    later("bank", 1, function() readBank(char()) end)
  elseif event == "TRADE_SKILL_SHOW" or event == "TRADE_SKILL_LIST_UPDATE" then
    later("recipes", 1, function() readRecipes(char()) end)
  elseif event == "CHARACTER_POINTS_CHANGED" or event == "PLAYER_TALENT_UPDATE" or event == "TRAIT_CONFIG_UPDATED" then
    later("talents", 1, function() pcall(readTalents, char()) end)
  elseif event == "TIME_PLAYED_MSG" then
    onPlayed(char(), ...)
  end
end)

for _, e in ipairs({ "PLAYER_ENTERING_WORLD", "PLAYER_LOGOUT", "PLAYER_LEVEL_UP", "SKILL_LINES_CHANGED", "CHAT_MSG_SKILL",
  "PLAYER_MONEY", "PLAYER_XP_UPDATE", "ZONE_CHANGED_NEW_AREA", "BAG_UPDATE_DELAYED", "PLAYER_EQUIPMENT_CHANGED",
  "QUEST_LOG_UPDATE", "UPDATE_FACTION", "BANKFRAME_OPENED", "PLAYERBANKSLOTS_CHANGED", "TRADE_SKILL_SHOW",
  "TRADE_SKILL_LIST_UPDATE", "TIME_PLAYED_MSG", "CHARACTER_POINTS_CHANGED", "PLAYER_TALENT_UPDATE", "TRAIT_CONFIG_UPDATED" }) do
  pcall(f.RegisterEvent, f, e)
end

-- ---------- Ouvrir l'app sur l'ordinateur (/fc app) ----------
-- Un addon ne peut lancer aucun programme ni ouvrir de lien. Trois cas :
--  * app jamais lancée sur cet ordinateur (App.lua vide) : lien de téléchargement à copier ;
--  * app installée : lien forevercompagnon://open/<page> à copier dans le navigateur (lance l'app même fermée),
--    et bouton « Ouvrir l'app » si elle tourne déjà en arrière-plan : la demande est notée puis l'interface rechargée,
--    WoW écrit la sauvegarde et l'app, qui la surveille, s'affiche.
local DOWNLOAD_URL = "https://github.com/Sc0rpi0V/forever-compagnon/releases/latest"
StaticPopupDialogs["FOREVERCOMPAGNON_OPEN_APP"] = {
  text = "%s",
  button1 = "Ouvrir l'app",
  button2 = CLOSE or "Fermer",
  hasEditBox = 1,
  editBoxWidth = 320,
  OnShow = function(self, data)
    local box = self.editBox or self.EditBox
    if box then box:SetText(data.url); box:HighlightText(); box:SetFocus() end
    local b1 = self.button1 or (self.GetButton1 and self:GetButton1())
    if b1 then if data.installed then b1:Show() else b1:Hide() end end
  end,
  OnAccept = function(_, data)
    -- Clic sur le bouton = action du joueur : le rechargement de l'interface est autorisé
    ForeverCompagnonDB.openApp = { t = time(), page = data.page }
    full("app")
    ReloadUI()
  end,
  EditBoxOnEscapePressed = function(self) self:GetParent():Hide() end,
  -- Le texte du lien ne doit pas être modifié par erreur : on le remet à chaque frappe
  EditBoxOnTextChanged = function(self, data) if data and self:GetText() ~= data.url then self:SetText(data.url); self:HighlightText() end end,
  timeout = 0, whileDead = 1, hideOnEscape = 1, preferredIndex = 3,
}
function ForeverCompagnonOpenApp(page)
  local app = ForeverCompagnonApp
  local copy = IsMacClient and IsMacClient() and "Cmd+C" or "Ctrl+C"
  local data, text
  if not app then
    data = { url = DOWNLOAD_URL, installed = false }
    text = "L'app Forever Compagnon n'est pas encore installée sur cet ordinateur.\n\nCopie ce lien (" .. copy .. ") et colle-le dans ton navigateur pour la télécharger (Mac ou Windows)."
  else
    data = { url = "forevercompagnon://open/" .. (page or ""), installed = true, page = page }
    text = "App ouverte en arrière-plan : clique sur « Ouvrir l'app ».\n\nApp fermée : copie ce lien (" .. copy .. ") et colle-le dans la barre d'adresse de ton navigateur, il la lance."
  end
  StaticPopup_Show("FOREVERCOMPAGNON_OPEN_APP", text, nil, data)
end

SLASH_FOREVERCOMPAGNON1 = "/fc"
SlashCmdList.FOREVERCOMPAGNON = function(msg)
  msg = (msg or ""):lower()
  if msg == "craft" or msg == "rentabilite" or msg == "rentabilité" then
    if ForeverCompagnonCraft then ForeverCompagnonCraft.Toggle() end
    return
  end
  local pct = msg:match("^commission%s+(%d+)")
  if pct then
    if ForeverCompagnonCraft then ForeverCompagnonCraft.SetCommission(tonumber(pct)) end
    print("|cffd9a94eForever Compagnon|r : commission HV à " .. pct .. " %.")
    return
  end
  -- Ouvrir l'app sur l'ordinateur : un addon ne peut rien lancer lui-même. On note la demande (avec la page voulue)
  -- puis on recharge l'interface pour que WoW écrive la sauvegarde ; l'app, qui tourne en arrière-plan, la voit et s'affiche.
  local page = msg:match("^app%s*(.*)$")
  if page then
    ForeverCompagnonOpenApp(page ~= "" and page or nil)
    return
  end
  if msg == "live off" then
    ForeverCompagnonDB.liveOff = true
    if LoggingChat then LoggingChat(false) end
    if LoggingCombat then LoggingCombat(false) end
    print("|cffd9a94eForever Compagnon|r : suivi en direct coupé (journaux de discussion et de combat désactivés).")
    return
  elseif msg == "live on" then
    ForeverCompagnonDB.liveOff = nil
    liveLogging()
    print("|cffd9a94eForever Compagnon|r : suivi en direct activé (journaux WoWChatLog.txt et WoWCombatLog.txt).")
    return
  elseif msg == "live" then
    local on = LoggingChat and LoggingChat()
    local combat = LoggingCombat and LoggingCombat()
    print("|cffd9a94eForever Compagnon|r : suivi en direct " .. (ForeverCompagnonDB.liveOff and "coupé (/fc live on)" or "actif")
      .. ", journal de discussion " .. (on and "ouvert" or "fermé") .. ", journal de combat " .. (combat and "ouvert" or "fermé")
      .. (flusher and "" or " (écriture forcée pas encore démarrée)") .. ".")
    if not ForeverCompagnonDB.liveOff then reopen() end
    return
  end
  full("manual")
  print("|cffd9a94eForever Compagnon|r : personnage relu. Tape /reload pour l'envoyer à l'app (ou déconnecte-toi).")
  print("Astuce : ouvre ton métier une fois pour exporter tes recettes, et ta banque pour son contenu.")
  print("Rentabilité de tes crafts : /fc craft (ou le bouton « Rentabilité » de la fenêtre de métier).")
  print("Suivi en direct : " .. (ForeverCompagnonDB.liveOff and "coupé (/fc live on)" or "actif (/fc live off pour le couper)"))
  print("Ouvrir l'app sur l'ordinateur : /fc app (ou /fc app equipement, metiers, direct…)")
end
