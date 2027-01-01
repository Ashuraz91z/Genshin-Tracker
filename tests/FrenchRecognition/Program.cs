using System;
using System.Collections.Generic;
using System.Linq;
using InventoryKamera;

static void Check(string input, string expected)
{
    var actual = FrenchRecognition.ForScanner(input);
    if (actual != expected) throw new Exception($"{input}: expected [{expected}], received [{actual}]");
}
Check("Maîtrise élémentaire +23", "Elemental Mastery +23");
Check("Recharge d’énergie +6,5 %", "Energy Recharge +6,5 %");
Check("Taux CRIT +3,9 %", "CRIT Rate +3,9 %");
Check("Bonus de DGT Électro 46,6 %", "electro DMG Bonus 46,6 %");
Check("Équipé par : Nomade", "Equipped : Wanderer");
Check("Fleur de la vie", "Flower of Life");
Check("Rideau du Gladiateur", "Gladiator's Finale");
Check("Nostalgie du Gladiateur", "Gladiator's Nostalgia");
Check("Épée émoussée", "Dull Blade");
Check("Maitrise\nelementaire +23", "Elemental Mastery +23");
Check("Maîtriseélémentaire +23", "Elemental Mastery +23");
Check("PV +1 234", "HP +1 234");
Check("Niv. 10", "niv. 10");
Check("inconnu", "inconnu");
Check("", "");
Console.WriteLine("15 checks passed: French names, accents, wrapped text, decimal commas, boundaries and unknown text.");
foreach (var sample in new[] { ("3,9 %", 3.9m), ("46.6%", 46.6m), ("1 234", 1234m), ("10 %", 10m), ("+23", 23m) })
    if (!FrenchRecognition.TryReadNumber(sample.Item1, out var value) || value != sample.Item2) throw new Exception("Numeric parsing failed: " + sample.Item1);
foreach (string invalid in new[] { "?", "3,9,1", "-1", "", "12abc" })
    if (FrenchRecognition.TryReadNumber(invalid, out _)) throw new Exception("Accepted invalid number: " + invalid);
Console.WriteLine("10 checks passed: French and English decimal separators, thousands and malformed numbers.");
var aliases = Newtonsoft.Json.JsonConvert.DeserializeObject<System.Collections.Generic.Dictionary<string,string>>(
    System.IO.File.ReadAllText(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "inventorylists", "french-aliases.json")));
foreach (var pair in aliases)
    Check(pair.Key, pair.Value);
Console.WriteLine($"{aliases.Count} paired French names passed against their English identifiers.");
foreach (string misread in new[] { "Œil", "OEil", "CEil", "Gil" })
    Check(misread + " de la perception", "Eye of Perception");
Check("Coeur de cendre", aliases["Cœur de cendre"]);
Console.WriteLine("5 checks passed: names whose œ is split or misread by OCR.");
foreach (var sample in new[] { ("0/2100",0), ("123 / 2100",123), ("2 345 / 3 000",2345) })
    if (!FrenchRecognition.TryReadInventoryCount(sample.Item1, out var count) || count != sample.Item2) throw new Exception("Inventory count failed");
foreach (string invalid in new[] { "1232100", "123/100", "12/?", "12/0", "-1/100", "" })
    if (FrenchRecognition.TryReadInventoryCount(invalid, out _)) throw new Exception("Guessed inventory count: " + invalid);
Console.WriteLine("9 checks passed: inventory totals, changed capacity and unreadable counts.");

var failures=new System.Collections.Generic.List<string>();
string Map(string name)=>new System.Collections.Generic.Dictionary<string,string>{{"hp","hp"},{"atk","atk"},{"hp%","hp_"},{"def","def"},{"critrate%","critRate_"},{"energyrecharge%","enerRech_"},{"atk%","atk_"},{"elementalmastery","eleMas"}}.TryGetValue(name,out var key)?key:null;
var rolls=FrenchRecognition.ReadArtifactSubstats("PV sans valeur\nhp+239\nTexte OCR sans nombre\ndef+23\ncritrate+3,5%(aactiver)\nenergyrecharge+5,2%",Map,failures.Add);
if(rolls.Count!=3||rolls[0].Key!="hp"||rolls[0].Value!=239||rolls[2].Key!="enerRech_"||rolls[2].Value!=5.2m||failures.Count!=0)throw new Exception("Non-stat lines or inactive previews corrupted artifact parsing.");
var broken=FrenchRecognition.ReadArtifactSubstats("atk+5,8%\ninconnu+12",Map,failures.Add);
if(broken.Count!=2||broken[0].Key!="atk_"||broken[1].Key!=""||broken[1].Value!=-1||failures.Count!=1)throw new Exception("Invalid active stats were silently accepted or dropped.");
failures.Clear();
if(FrenchRecognition.ReadArtifactSubstats("atk+0,5 %",Map,failures.Add)[0].Key!=""||failures.Count!=1)throw new Exception("Dropped-digit percent must stay an error.");
failures.Clear();
if(FrenchRecognition.ReadArtifactSubstats("atk+1,6 %",Map,failures.Add)[0].Value!=1.6m||failures.Count!=0)throw new Exception("3-star percent rolls must be accepted.");
var noPlus=FrenchRecognition.ReadArtifactSubstats("defh5",Map,failures.Add);
if(noPlus.Count!=1||noPlus[0].Key!="def"||noPlus[0].Value!=15||failures.Count!=0)throw new Exception("Missing + with a 1-like letter not repaired.");
var ocr=FrenchRecognition.ReadArtifactSubstats("hp+i1,1 %\ndef+16(a\nhp+h9\natk+n,1 %\natk+hi6",Map,failures.Add);
if(ocr.Count!=4||ocr[0].Key!="hp_"||ocr[0].Value!=11.1m||ocr[1].Value!=19||ocr[2].Key!="atk_"||ocr[2].Value!=11.1m||ocr[3].Value!=16||failures.Count!=0)throw new Exception("OCR digit-1 confusions or truncated inactive marker not handled.");
failures.Clear();
var gluedAtk=FrenchRecognition.ReadArtifactSubstats("atqh2",Map,failures.Add);
if(gluedAtk.Count!=1||gluedAtk[0].Key!="atk"||gluedAtk[0].Value!=12||failures.Count!=0)throw new Exception("French stat name glued to its value not translated.");
failures.Clear();
var strayLetter=FrenchRecognition.ReadArtifactSubstats("maitrise elementairet+33",Map,failures.Add);
if(strayLetter.Count!=1||strayLetter[0].Key!="eleMas"||strayLetter[0].Value!=33||failures.Count!=0)throw new Exception("Letter left before the + not ignored.");
failures.Clear();
var setStop=FrenchRecognition.ReadArtifactSubstats("hp+239\n2-piece: +18% ATK",Map,failures.Add);
if(setStop.Count!=1)throw new Exception("Set bonuses were parsed as substats.");
Console.WriteLine("Artifact OCR regressions: non-stat line gaps, inactive rolls, French decimals, truncated suffixes and set boundaries passed.");

var equipmentNames = new System.Collections.Generic.Dictionary<string,string> {
    {"sangonomiyakokomi","SangonomiyaKokomi"}, {"skirk","Skirk"}, {"raidenshogun","RaidenShogun"}, {"wanderer","Wanderer"}
};
string FindEquipmentOwner(string name) => equipmentNames.TryGetValue(name,out var key) ? key : null;
foreach (var sample in new[] {
    ("Équipé par Sangonomiya Kokomi", "SangonomiyaKokomi"),
    ("Équipé par Skirk", "Skirk"),
    ("Equipped: Skirk", "Skirk"),
    ("Équipé par : Sangonomiya Kokomi", "SangonomiyaKokomi"),
    ("  EQUIPE PAR\u00a0Sangonomiya\nKokomi  ", "SangonomiyaKokomi"),
    ("Equipped Sangonomiya Kokomi", "SangonomiyaKokomi"),
    ("Equipped: Sangonomiya Kokomi", "SangonomiyaKokomi"),
    ("Equipped : Raiden Shogun", "RaidenShogun"),
    ("Équipé par Shogun Raiden", "RaidenShogun"),
    ("Équipé par Nomade", "Wanderer"),
    ("Équipé : Nomade", "Wanderer"),
    // Portrait touching the label, as replayed from the 26/12/2026 recording.
    ("\\Équipé par Skirk", "Skirk"),
    ("- Équipé par Skirk", "Skirk"),
    ("‘Equipé par Skirk", "Skirk"),
    ("_Equipé par Skirk", "Skirk"),
    ("* Equipe par Skirk", "Skirk")
}) {
    var owner=FrenchRecognition.ReadEquippedCharacter(sample.Item1,FindEquipmentOwner);
    if(owner!=sample.Item2)throw new Exception("Equipment owner failed: "+sample.Item1+" => "+owner);
    if(FrenchRecognition.ReadEquippedCharacter(FrenchRecognition.ForScanner(sample.Item1),FindEquipmentOwner)!=owner)
        throw new Exception("Pre-normalized OCR changed the equipment owner.");
}
foreach (var text in new[] {null,"","Non équipé","Non équipé par Sangonomiya Kokomi","Sangonomiya Kokomi","Équipé par", "Equipped:","Équipé par inconnu","Équipé par Sangonomiya Kokomi 123"})
    if(FrenchRecognition.ReadEquippedCharacter(text,FindEquipmentOwner)!=null)throw new Exception("Guessed owner: "+text);
Console.WriteLine("Equipment regressions passed: real Kokomi label without colon, French/English variants, wrapped OCR, aliases and absent/unknown owners.");

foreach (var (read, name, traveler, expected) in new[] {
    (" soflashette", "Soflashette", "soflash", true), ("soflashetle", "Soflashette", "soflash", true), ("soflash", "Soflashette", "soflash", false),
    ("lumina", "Lumine", "lumina", false), ("skirk", "", "soflash", false), ("skirk", null, null, false), ("nila", "Nilo", null, false), ("élo", "Elo", null, true),
    ("lumineh", "lumine", null, false), ("lumine", "lumine", null, true), ("lumineh", "Lumineh", "lumine", true)
})
    if (FrenchRecognition.IsCustomName(read, name, traveler) != expected) throw new Exception($"Custom name failed: {read} / {name} / {traveler}");
Console.WriteLine("Custom name checks passed: Manekina told apart from the Traveler, one misread letter, accents and empty setting.");

// Amber is misread as the Traveler in the middle of the round: the scan goes on, and stops once three known names follow each other.
var visited = new HashSet<string>();
int repeats = 0;
string[] round = { "TravelerCryo", "Lisa", "TravelerCryo", "Diluc", "TravelerCryo", "Lisa", "TravelerCryo" };
int stop = Array.FindIndex(round, name => FrenchRecognition.RoundFinished(visited, name, ref repeats));
if (stop != 6 || visited.Count != 3) throw new Exception($"Character round stopped at {stop} with {visited.Count} names.");
Console.WriteLine("Character round checks passed: one misread name does not end the scan.");

// Same lookup rules as GenshinProcesor.FindElementByName: exact, else the only element containing the text.
var elementNames=new[]{"pyro","hydro","dendro","electro","anemo","cryo","geo"};
string FindElement(string word)=>elementNames.Contains(word)?word:elementNames.Count(e=>e.Contains(word))==1?elementNames.First(e=>e.Contains(word)):"";
foreach (var sample in new[] {
    ("+ Cryo / Skirk","cryo"), ("> Cryo / Skirk","cryo"), ("r Cryo / Skirk .","cryo"), ("a\n_ Cryo / Aloy","cryo"), ("‘Dendro / Yaoyao","dendro"),
    ("Cryo / Layla","cryo"), ("Géo / Noëlle","geo"), ("Hydro Sangonomiya\n/ Kokomi","hydro"), ("+ / Skirk",""), ("/ Skirk","")
}) {
    var element=FrenchRecognition.ReadElement(FrenchRecognition.ForScanner(sample.Item1).ToLower().Trim().Split('/')[0],FindElement);
    if(element!=sample.Item2)throw new Exception("Element failed: "+sample.Item1+" => "+element);
}
Console.WriteLine("Character header regressions passed: vision emblem read as a symbol, wrapped names and missing elements.");
