using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace InventoryKamera
{
    public sealed class ReplayNames { public string Traveler = "", Wanderer = "", Manekin = "", Language = GameLanguage.French; }

    /// <summary>
    /// Reads the captures of a user's bug report again, without the game or their account, and compares with what their Kamera had read.
    /// Writes a page (rapport.html) and a GOOD file next to the report. Whole item cards are kept in a report, so weapons and artifacts are read in full;
    /// of the characters only the name banners that failed can be read again.
    /// </summary>
    public static class Replay
    {
        private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();
        private const long MaxFile = 50L * 1024 * 1024; // the report comes from someone else: nothing in it is normally over a few MB
        private static readonly Regex Wanted = new Regex(@"(?:^|/)((?:weapons/weapon|artifacts/artifact|ocr-errors/(?:weapon|artifact)-)\d{1,6}/(?:card\.png|weapon\.json|artifact\.json|log\.txt)|characters/-?\d+\.png|materials/[A-Za-z][A-Za-z0-9]{0,100}_Quantity\.png|infos\.txt)$", RegexOptions.IgnoreCase);

        private sealed class Piece
        {
            public string Name, Status, Image;
            public int Id;
            public bool Weapon, Valid;
            public JObject Before, After;
            public readonly List<string> Errors = new List<string>();
        }

        /// <summary>The useful files of a report (ZIP or extracted folder), by their path in the report. Dispose the archive when done.</summary>
        public static Dictionary<string, Func<byte[]>> Open(string source, out IDisposable archive)
        {
            var files = new Dictionary<string, Func<byte[]>>(StringComparer.OrdinalIgnoreCase);
            void Add(string path, long size, Func<byte[]> read)
            {
                var match = Wanted.Match(path.Replace('\\', '/'));
                if (match.Success && size <= MaxFile && !files.ContainsKey(match.Groups[1].Value)) files.Add(match.Groups[1].Value, read);
            }
            archive = null;
            if (Directory.Exists(source))
            {
                string root = Path.GetFullPath(source).TrimEnd('\\', '/');
                foreach (string path in Directory.GetFiles(root, "*", SearchOption.AllDirectories))
                    Add(path.Substring(root.Length + 1), new FileInfo(path).Length, () => File.ReadAllBytes(path));
                return files;
            }
            var zip = ZipFile.OpenRead(source);
            archive = zip;
            foreach (var entry in zip.Entries)
                Add(entry.FullName, entry.Length, () =>
                {
                    using (var stream = entry.Open())
                    using (var copy = new MemoryStream()) { stream.CopyTo(copy); return copy.ToArray(); }
                });
            return files;
        }

        /// <summary>Language and custom names written in the report. Empty when they are absent (before 1.0.8) or hidden ("***").</summary>
        public static ReplayNames Names(string source)
        {
            var files = Open(source, out var archive);
            using (archive)
            {
                string infos = Text(files, "infos.txt");
                string Value(string name)
                {
                    string value = Regex.Match(infos, "^" + Regex.Escape(name) + @"\s*[=:]\s*(.*?)\s*$", RegexOptions.Multiline).Groups[1].Value;
                    return value.Contains("***") ? "" : value;
                }
                return new ReplayNames { Traveler = Value("TravelerName"), Wanderer = Value("WandererName"), Manekin = Value("ManekinName"),
                    Language = Value("Langue du jeu") == "EN" ? GameLanguage.English : GameLanguage.French };
            }
        }

        /// <summary>Names of the fields whose value changed between two reads of the same piece.</summary>
        public static List<string> Differences(JObject before, JObject after) =>
            after.Properties().Select(p => p.Name).Union(before.Properties().Select(p => p.Name)).Where(name => !JToken.DeepEquals(before[name], after[name])).ToList();

        /// <returns>The path of the page to open.</returns>
        public static string Run(string source, ReplayNames names, Action<string> progress)
        {
            var files = Open(source, out var archive);
            using (archive)
            {
                var cards = files.Keys.Where(path => path.EndsWith("card.png", StringComparison.OrdinalIgnoreCase)).OrderBy(path => path.Length).ThenBy(path => path, StringComparer.Ordinal).ToList();
                var tiles = files.Keys.Where(path => path.EndsWith("_Quantity.png", StringComparison.OrdinalIgnoreCase)).OrderBy(path => path, StringComparer.Ordinal).ToList();
                var banners = files.Keys.Where(path => path.StartsWith("characters/", StringComparison.OrdinalIgnoreCase)).ToList();
                if (cards.Count + tiles.Count + banners.Count == 0) throw new InvalidDataException("Aucune capture à relire dans ce rapport.");

                string full = Path.GetFullPath(source).TrimEnd('\\', '/');
                string folder = Path.Combine(Path.GetDirectoryName(full), Path.GetFileNameWithoutExtension(full) + "-relecture-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"));
                Directory.CreateDirectory(Path.Combine(folder, "images"));

                Properties.Settings.Temporary = true;
                Properties.Settings.Default.GameLanguage = names.Language;
                Properties.Settings.Default.ManekinName = names.Manekin.Trim();
                GenshinProcesor.ReloadData();
                GenshinProcesor.RestartEngines();
                if (!string.IsNullOrWhiteSpace(names.Traveler)) GenshinProcesor.UpdateCharacterName("traveler", names.Traveler);
                if (!string.IsNullOrWhiteSpace(names.Wanderer)) GenshinProcesor.UpdateCharacterName("wanderer", names.Wanderer);

                var weapons = new WeaponScraper();
                var artifacts = new ArtifactScraper();
                var pieces = new List<Piece>();
                foreach (string path in cards)
                {
                    progress?.Invoke("Carte " + (pieces.Count + 1) + " sur " + cards.Count);
                    var piece = ReadPiece(files, path, weapons, artifacts);
                    pieces.Add(piece);
                    if (piece.Status != "Identique") File.WriteAllBytes(Path.Combine(folder, piece.Image), files[path]());
                }

                var materials = new SortedDictionary<string, int>(StringComparer.Ordinal);
                var materialRows = new StringBuilder();
                foreach (string path in tiles)
                {
                    progress?.Invoke("Matériau " + (materials.Count + 1) + " sur " + tiles.Count);
                    string name = Regex.Match(path, @"/(\w+)_Quantity", RegexOptions.IgnoreCase).Groups[1].Value, image = "images/" + name + "_Quantity.png";
                    int count = Try(files[path], MaterialScraper.ReadMaterialCount);
                    materials[name] = count;
                    File.WriteAllBytes(Path.Combine(folder, image), files[path]());
                    materialRows.Append("<figure" + (count > 0 ? "" : " class=bad") + "><img src=\"" + H(image) + "\" alt=\"\"><figcaption><b>" + (count > 0 ? count.ToString() : "illisible") + "</b> " + H(name) + "</figcaption></figure>");
                }

                var bannerRows = new StringBuilder();
                foreach (string path in banners)
                {
                    progress?.Invoke("Bandeaux de noms");
                    string image = "images/nom" + Path.GetFileName(path);
                    File.WriteAllBytes(Path.Combine(folder, image), files[path]());
                    bannerRows.Append("<tr><td><img src=\"" + H(image) + "\" alt=\"\"><td>" + H(Try(files[path], ReadBanner) ?? "image illisible"));
                }

                var good = new JObject { ["format"] = "GOOD", ["version"] = 2, ["source"] = "Inventory_Kamera_FR" };
                if (pieces.Any(p => p.Weapon)) good["weapons"] = new JArray(pieces.Where(p => p.Weapon && p.Valid).Select(p => p.After));
                if (pieces.Any(p => !p.Weapon)) good["artifacts"] = new JArray(pieces.Where(p => !p.Weapon && p.Valid).Select(p => p.After));
                if (materials.Values.Any(count => count > 0)) good["materials"] = JObject.FromObject(materials.Where(m => m.Value > 0).ToDictionary(m => m.Key, m => m.Value));
                File.WriteAllText(Path.Combine(folder, "relecture-GOOD.json"), good.ToString(Formatting.Indented));

                string page = Path.Combine(folder, "rapport.html");
                File.WriteAllText(page, Page(Path.GetFileName(full), Text(files, "infos.txt"), names, pieces, materialRows.ToString(), bannerRows.ToString()), new UTF8Encoding(false));
                Logger.Info("Relecture terminée : {0} cartes, {1} matériaux, {2} bandeaux.", pieces.Count, tiles.Count, banners.Count);
                return page;
            }
        }

        private static Piece ReadPiece(Dictionary<string, Func<byte[]>> files, string path, WeaponScraper weapons, ArtifactScraper artifacts)
        {
            var match = Regex.Match(path, @"(weapon|artifact)-?(\d+)/card\.png$", RegexOptions.IgnoreCase);
            string folder = path.Substring(0, path.Length - "card.png".Length);
            var piece = new Piece { Weapon = match.Groups[1].Value.Equals("weapon", StringComparison.OrdinalIgnoreCase), Id = int.Parse(match.Groups[2].Value) };
            piece.Name = (piece.Weapon ? "Arme" : "Artéfact") + " n° " + piece.Id;
            piece.Image = "images/" + (piece.Weapon ? "arme" : "artefact") + piece.Id + ".png";
            try { string before = Text(files, folder + (piece.Weapon ? "weapon.json" : "artifact.json")); if (before != "") piece.Before = JObject.Parse(before); }
            catch (JsonException) { } // cut by a closed Kamera: read as a new piece

            ScanReport.TakeErrors();
            try
            {
                using (var card = Load(files[path]()))
                {
                    Navigation.UseCardFormat(card.Size);
                    var zones = piece.Weapon ? weapons.Split(card) : artifacts.Split(card);
                    try
                    {
                        if (piece.Weapon ? weapons.IsEnhancementMaterial(zones[0]) : ArtifactScraper.IsEnhancementMaterial(card))
                            piece.Errors.Add("Pris pour un matériau d'amélioration : le scan s'arrêterait ici.");
                        if (piece.Weapon)
                        {
                            var weapon = weapons.CatalogueFromBitmapsAsync(zones, piece.Id).Result;
                            piece.Valid = weapon.IsValid();
                            piece.After = JObject.Parse(JsonConvert.SerializeObject(weapon));
                            Check(weapon.HasValidWeaponName(), "nom"); Check(weapon.HasValidRarity(), "rareté"); Check(weapon.HasValidLevel(), "niveau");
                            Check(weapon.HasValidRefinementLevel(), "raffinement"); Check(weapon.HasValidEquippedCharacter(), "porteur");
                        }
                        else
                        {
                            var artifact = ArtifactScraper.CatalogueFromBitmapsAsync(zones, piece.Id).Result;
                            piece.Valid = artifact.IsValid();
                            piece.After = JObject.Parse(JsonConvert.SerializeObject(artifact));
                            Check(artifact.HasValidSetName(), "set"); Check(artifact.HasValidSlot(), "emplacement"); Check(artifact.HasValidRarity(), "rareté"); Check(artifact.HasValidLevel(), "niveau");
                            Check(artifact.HasValidMainStat(), "statistique principale"); Check(artifact.HasValidSubStats(), "sous-statistiques"); Check(artifact.HasValidEquippedCharacter(), "porteur");
                        }
                    }
                    finally { zones.ForEach(zone => zone.Dispose()); }
                }
            }
            catch (Exception error) when (!(error is OutOfMemoryException)) { piece.Valid = false; piece.Errors.Add(OcrFailure.Describe(error)); }
            piece.Errors.AddRange(ScanReport.TakeErrors());

            bool failedBefore = path.StartsWith("ocr-errors/", StringComparison.OrdinalIgnoreCase) || files.ContainsKey(folder + "log.txt");
            piece.Status = piece.Errors.Count > 0 ? "Erreur" : failedBefore ? "Corrigé" : piece.Before == null ? "Nouveau" : Differences(piece.Before, piece.After).Count > 0 ? "Changé" : "Identique";
            return piece;

            void Check(bool valid, string field) { if (!valid) piece.Errors.Add("Lecture invalide : " + field); }
        }

        private static string ReadBanner(Bitmap banner)
        {
            string text = CharacterScraper.ReadNameAndElement(banner, out _), read = Regex.Replace(text.Split('/').Last(), @"[\W]", "");
            string found = GenshinProcesor.IsManekin(read) ? "Manekin ou Manekina" : GenshinProcesor.FindClosestCharacterName(read, 75);
            return "Lu : « " + text.Replace("\n", " ") + " » → " + (string.IsNullOrWhiteSpace(found) ? "personnage inconnu" : found);
        }

        private static T Try<T>(Func<byte[]> png, Func<Bitmap, T> read)
        {
            try { using (var image = Load(png())) return read(image); }
            catch (Exception error) when (!(error is OutOfMemoryException)) { Logger.Warn(error, "Capture illisible"); return default(T); }
        }

        // Same pixel format as a live capture, and no link to the stream.
        private static Bitmap Load(byte[] png)
        {
            using (var stream = new MemoryStream(png))
            using (var image = new Bitmap(stream))
            {
                var copy = new Bitmap(image.Width, image.Height, PixelFormat.Format24bppRgb);
                using (var graphics = Graphics.FromImage(copy))
                {
                    graphics.CompositingMode = CompositingMode.SourceCopy;
                    graphics.InterpolationMode = InterpolationMode.NearestNeighbor;
                    graphics.PixelOffsetMode = PixelOffsetMode.Half;
                    graphics.DrawImage(image, new Rectangle(0, 0, copy.Width, copy.Height), 0, 0, image.Width, image.Height, GraphicsUnit.Pixel);
                }
                return copy;
            }
        }

        private static string Text(Dictionary<string, Func<byte[]>> files, string path) => files.TryGetValue(path, out var read) ? Encoding.UTF8.GetString(read()).TrimStart('\uFEFF') : "";

        // Everything shown comes from someone else's report or from OCR: always encoded.
        private static string H(string text) => WebUtility.HtmlEncode(text ?? "");

        private static string Show(JToken value) => value == null ? "absent"
            : value is JArray list ? string.Join(", ", list.Select(item => item is JObject stat ? stat["key"] + " " + stat["value"] : item.ToString()))
            : value.ToString() == "" ? "vide" : value.ToString();

        private static string Page(string title, string infos, ReplayNames names, List<Piece> pieces, string materials, string banners)
        {
            var html = new StringBuilder("<!DOCTYPE html><html lang=fr><meta charset=utf-8><title>Relecture · " + H(title) + "</title><style>"
                + "body{font:15px/1.5 Segoe UI,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#1d2433}td{vertical-align:top;padding:.8rem;border-top:1px solid #d5dae3}td img{max-width:260px}"
                + "del{color:#a12622}ins{color:#17683a;text-decoration:none;font-weight:600}.bad{color:#a12622}pre{white-space:pre-wrap}.tiles{display:flex;flex-wrap:wrap;gap:.8rem}figure{margin:0;width:150px;overflow-wrap:anywhere}</style>");
            html.Append("<h1>Relecture de " + H(title) + "</h1><p>Relu avec Kamera FR " + H(Diagnostics.CurrentVersion) + ", langue " + H(names.Language.ToUpper())
                + ". Voyageur : " + H(names.Traveler == "" ? "non précisé" : names.Traveler) + ".</p>");
            if (names.Traveler == "") html.Append("<p class=bad>Sans le nom du Voyageur, son équipement peut être signalé sans porteur ou en erreur.</p>");

            html.Append("<ul>");
            foreach (string status in new[] { "Erreur", "Changé", "Corrigé", "Nouveau", "Identique" })
                html.Append("<li>" + status + " : " + pieces.Count(p => p.Status == status && p.Weapon) + " armes, " + pieces.Count(p => p.Status == status && !p.Weapon) + " artéfacts");
            html.Append("</ul>");
            foreach (bool weapon in new[] { false, true })
            {
                var ids = pieces.Where(p => p.Weapon == weapon).Select(p => p.Id).ToList();
                var missing = ids.Count == 0 ? new List<int>() : Enumerable.Range(0, ids.Max()).Except(ids).ToList();
                if (missing.Count > 0) html.Append("<p class=bad>" + (weapon ? "Armes" : "Artéfacts") + " sans capture (" + missing.Count + ") : n° " + string.Join(", ", missing.Take(200)) + (missing.Count > 200 ? "…" : "")
                    + ". Écartés par le filtre de rareté ou de niveau, ou perdus pendant le scan.</p>");
            }

            html.Append("<h2>Pièces à regarder</h2><table>");
            foreach (var piece in pieces.Where(p => p.Status != "Identique").OrderBy(p => Array.IndexOf(new[] { "Erreur", "Changé", "Corrigé", "Nouveau" }, p.Status)))
            {
                html.Append("<tr><td><img loading=lazy src=\"" + H(piece.Image) + "\" alt=\"\"><td><b>" + H(piece.Name) + " · " + piece.Status + "</b>");
                if (piece.Errors.Count > 0) html.Append("<pre class=bad>" + H(string.Join("\n", piece.Errors)) + "</pre>");
                var changed = piece.Before == null || piece.After == null ? new List<string>() : Differences(piece.Before, piece.After);
                foreach (var field in (piece.After ?? piece.Before ?? new JObject()).Properties())
                    html.Append("<br>" + H(field.Name) + " : " + (changed.Contains(field.Name) ? "<del>" + H(Show(piece.Before[field.Name])) + "</del> → <ins>" + H(Show(field.Value)) + "</ins>" : H(Show(field.Value))));
            }
            html.Append("</table>");
            if (banners != "") html.Append("<h2>Noms de personnages non reconnus pendant le scan</h2><table>" + banners + "</table>");
            if (materials != "") html.Append("<h2>Matériaux</h2><p>Le rapport ne garde pas la quantité lue chez l'utilisateur : comparez le nombre à l'image.</p><div class=tiles>" + materials + "</div>");
            return html.Append("<h2>Informations du rapport</h2><pre>" + H(infos) + "</pre></html>").ToString();
        }
    }
}
