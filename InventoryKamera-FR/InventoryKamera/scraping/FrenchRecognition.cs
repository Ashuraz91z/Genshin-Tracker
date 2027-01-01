using Newtonsoft.Json;
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace InventoryKamera
{
    internal static class FrenchRecognition
    {
        private static readonly Lazy<Dictionary<string, string>> Names = new Lazy<Dictionary<string, string>>(() =>
            JsonConvert.DeserializeObject<Dictionary<string, string>>(File.ReadAllText(
                Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "inventorylists", "french-aliases.json"))));
        private static readonly Lazy<Dictionary<string, string>> Replacements = new Lazy<Dictionary<string, string>>(() =>
        {
            var map = new Dictionary<string, string>();
            foreach (var pair in Names.Value)
            {
                string key = Normalize(pair.Key);
                if (map.TryGetValue(key, out var existing) && existing != pair.Value)
                    throw new InvalidDataException("Nom français ambigu : " + pair.Key);
                map[key] = pair.Value;
                // OCR splits or misreads the ligature: "Œil" comes back as "OEil", "CEil" or "Gil".
                foreach (string misread in new[] { "oe", "ce", "g" })
                    if (pair.Key.IndexOf("œ", StringComparison.OrdinalIgnoreCase) >= 0)
                        map[Normalize(pair.Key.ToLowerInvariant().Replace("œ", misread))] = pair.Value;
            }
            foreach (var pair in new Dictionary<string, string> {
                ["PV"] = "HP", ["ATQ"] = "ATK", ["DÉF"] = "DEF",
                ["Recharge d'énergie"] = "Energy Recharge", ["Maîtrise élémentaire"] = "Elemental Mastery",
                ["Bonus de soins"] = "Healing Bonus", ["Taux CRIT"] = "CRIT Rate", ["DGT CRIT"] = "CRIT DMG",
                ["Bonus de DGT physiques"] = "Physical DMG Bonus", ["Équipé par"] = "Equipped",
                ["Équipé"] = "Equipped", ["Equipped"] = "Equipped", ["Filtrer"] = "Filter",
                ["Filtre"] = "Filter", ["Niveau"] = "Level", ["Qualité"] = "Quality", ["pièces"] = "piece", ["Voyageur"] = "Traveler",
                ["Voyageuse"] = "Traveler", ["Nomade"] = "Wanderer"
            }) map[Normalize(pair.Key)] = pair.Value;
            foreach (string element in new[] {"Pyro", "Hydro", "Cryo", "Anémo", "Géo", "Électro", "Dendro"})
                map[Normalize("Bonus de DGT " + element)] = Normalize(element) + " DMG Bonus";
            return map;
        });
        private static readonly Lazy<Regex> Pattern = new Lazy<Regex>(() => new Regex(
            @"(?<![\p{L}\p{N}])(?:" + string.Join("|", Replacements.Value.Keys
                .OrderByDescending(k => k.Length).Select(k => Regex.Escape(k).Replace(@"\ ", @"\s*")))
            + @")(?![\p{L}\p{N}])", RegexOptions.CultureInvariant, TimeSpan.FromSeconds(2)));

        internal static string Normalize(string text)
        {
            var result = new StringBuilder();
            foreach (char c in (text ?? "").Normalize(NormalizationForm.FormD))
                if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                    result.Append(c);
            return result.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant()
                .Replace('’', '\'').Replace('œ', 'o').Replace('\u00a0', ' ').Replace('\u202f', ' ');
        }

        // The vision emblem can touch the text and be read as a symbol ("+ cryo / skirk"): take the first word that is an element.
        // Words under 3 letters are skipped, because the lookup also accepts fragments ("a" would match "anemo").
        internal static string ReadElement(string beforeSlash, Func<string,string> findElement)
        {
            return Regex.Split(beforeSlash ?? "", @"[^\p{L}]+").Where(word => word.Length >= 3)
                .Select(findElement).FirstOrDefault(element => !string.IsNullOrWhiteSpace(element)) ?? "";
        }

        // The round of characters is over after three known names in a row: a single one can be a misread, and must not end the scan.
        internal static bool RoundFinished(ISet<string> visited, string name, ref int repeats)
        {
            repeats = visited.Add(name) ? 0 : repeats + 1;
            return repeats >= 3;
        }

        // True when the text read is this custom name, give or take one misread letter, and not the other one (the Traveler's).
        internal static bool IsCustomName(string read, string name, string other)
        {
            string Simplify(string text) => Regex.Replace(Normalize(text), @"\W", "");
            string found = Simplify(read), wanted = Simplify(name);
            if (wanted.Length == 0 || found.Length != wanted.Length || found == Simplify(other)) return false;
            return found.Where((letter, i) => letter != wanted[i]).Count() <= (wanted.Length >= 6 ? 1 : 0);
        }

        internal static string ReadEquippedCharacter(string text, Func<string,string> findCharacter)
        {
            // French equipment labels omit the colon used by the English UI.
            // The portrait can touch the label and be read as a symbol ("\Équipé par Layla"): skip anything but letters.
            var match = Regex.Match(ForScanner(text),
                @"^[^\p{L}]*equipped(?:\s*:\s*|\s+)([\p{L}][\p{L}\s'.-]*)\s*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            if (!match.Success) return null;
            string name = Regex.Replace(match.Groups[1].Value, @"[^\p{L}]", "").ToLowerInvariant();
            return findCharacter(name);
        }

        internal static bool TryReadInventoryCount(string text, out int count)
        {
            count = 0;
            string[] parts = Regex.Replace(text ?? "", @"\s", "").Split('/');
            return parts.Length == 2 && int.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out count)
                && int.TryParse(parts[1], NumberStyles.None, CultureInfo.InvariantCulture, out int capacity)
                && capacity > 0 && count >= 0 && count <= capacity;
        }

        internal static bool TryReadNumber(string text, out decimal value)
        {
            string number = Regex.Replace(text ?? "", @"[\s%+]", "").Replace(',', '.');
            return decimal.TryParse(number, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out value);
        }

        internal static List<KeyValuePair<string,decimal>> ReadArtifactSubstats(string text, Func<string,string> findStat, Action<string> error)
        {
            var stats=new List<KeyValuePair<string,decimal>>();
            foreach(string raw in (text??"").Split('\n'))
            {
                string line=Regex.Replace(Normalize(raw),@"\s","");
                if(string.IsNullOrWhiteSpace(line))continue;
                if(line.Contains(":")||line.Contains("piece")||line.Contains("set")||line.Contains("2-"))break;
                if(!line.Any(char.IsDigit))continue;
                // Locked preview rolls are not active substats; do not add their values to the export.
                // OCR often cuts the marker to "(a" / "(aact", so accept any "(a…" tail.
                if(Regex.IsMatch(line,@"\(a[a-z]*\)?$"))continue;
                line=Regex.Replace(line,@"^[^a-zA-Z]*","");
                // A missing "+" ("defh5" for "DÉF+15"): put it back, turning a "1"-like letter just before the digits into "1".
                if(!line.Contains("+"))line=Regex.Replace(line,@"^(.*?)([ilhjt|!]*)(\d)",m=>m.Groups[1].Value+"+"+(m.Groups[2].Length>0?"1":"")+m.Groups[3].Value);
                // OCR turns 1s into letters: "n" is "11", other glyphs (i l h j t | !) are one "1"; repaired after "+" only.
                // ("atk+n,1%" -> "11,1%", "atk+hi6" -> "16"). A % roll under 1 still means a dropped digit: error (3-star rolls go down to 1.6 %).
                line=Regex.Replace(line,@"(?<=\+)[^+]*",m=>Regex.Replace(m.Value.Replace("n","11"),@"[ilhjt|!]+","1"));
                var match=Regex.Match(line,@"^(.*?)(\d+.*)$");
                string name=Regex.Replace(match.Groups[1].Value,@"[^\w]","");
                string valueText=match.Groups[2].Value;
                // "atqh2" ("ATQ+12"): glued to the digits, the French name was not translated by ForScanner yet.
                string Find(string stat)=>findStat(Regex.Replace(Normalize(ForScanner(stat)),@"[^\w]","")+(valueText.Contains("%")?"%":""))??"";
                string key=Find(name);
                // The "+" can also leave a letter before it ("maitrise elementairet+33").
                if(key=="")key=Find(Regex.Replace(name,"[ilhjt]$",""));
                decimal value;
                if(string.IsNullOrWhiteSpace(key)||!TryReadNumber(valueText,out value)||value<=0||(valueText.Contains("%")&&value<1))
                {
                    error("Sous-statistique illisible : « "+raw.Trim()+" ». Cette pièce est exclue de l’export valide.");
                    stats.Add(new KeyValuePair<string,decimal>("",-1));
                    continue;
                }
                stats.Add(new KeyValuePair<string,decimal>(key,value));
            }
            return stats;
        }

        internal static string ForScanner(string text)
        {
            string normalized = Normalize(text);
            return Pattern.Value.Replace(normalized, match => {
                string key = Regex.Replace(match.Value, @"\s+", " ");
                if (Replacements.Value.TryGetValue(key, out var value)) return value;
                string compact = Regex.Replace(key, @"\s", "");
                return Replacements.Value.First(p => Regex.Replace(p.Key, @"\s", "") == compact).Value;
            });
        }
    }
}
