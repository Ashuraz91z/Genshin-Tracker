using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace InventoryKamera
{
    internal sealed class UpdateInfo { public string Version, Url, Package, Sha256, Notes; }

    /// <summary>Update check against the project's public GitHub releases, and the bug-report bundle.</summary>
    internal static class Diagnostics
    {
        internal const string Repo = "Ashuraz91z/Genshin-Tracker";
        private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();
        internal static string CurrentVersion => Assembly.GetExecutingAssembly().GetName().Version.ToString(3);

        internal static string LatestVersion; // null until GitHub answered

        // Reads the latest public release; nothing about the user or the PC is sent (a plain GET with a generic client name).
        // Nothing is installed without a click (see Updater). Without a published SHA-256, only the release page is offered.
        internal static async Task<UpdateInfo> CheckForUpdate()
        {
            try
            {
                ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
                using (var client = new HttpClient { Timeout = TimeSpan.FromSeconds(8) })
                {
                    client.DefaultRequestHeaders.UserAgent.ParseAdd("KameraFR/" + CurrentVersion);
                    client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
                    var release = JObject.Parse(await client.GetStringAsync("https://api.github.com/repos/" + Repo + "/releases/latest"));
                    string url = (string)release["html_url"];
                    if (url == null || !url.StartsWith("https://github.com/" + Repo + "/")) return null;
                    foreach (var asset in release["assets"] as JArray ?? new JArray())
                    {
                        var match = Regex.Match((string)asset["name"] ?? "", @"^GenshinTracker-KameraFR-(\d+\.\d+\.\d+)\.zip$");
                        if (match.Success && Version.TryParse(match.Groups[1].Value, out var latest))
                        {
                            LatestVersion = latest.ToString(3);
                            if (latest <= new Version(CurrentVersion)) return null;
                            string package = (string)asset["browser_download_url"] ?? "", digest = (string)asset["digest"] ?? "";
                            bool installable = package.StartsWith("https://github.com/" + Repo + "/releases/download/") && Regex.IsMatch(digest, "^sha256:[0-9a-f]{64}$");
                            return new UpdateInfo { Version = latest.ToString(3), Url = url, Package = installable ? package : null, Sha256 = installable ? digest.Substring(7) : null, Notes = (string)release["body"] ?? "" };
                        }
                    }
                }
            }
            catch (Exception error) when (error is HttpRequestException || error is TaskCanceledException || error is Newtonsoft.Json.JsonException || error is InvalidOperationException)
            {
                Logger.Debug("Vérification de mise à jour impossible : {0}", error.Message);
            }
            return null;
        }

        // Version, settings and logs, with the account name, UID, PC and Windows user names hidden. No captures, no password.
        internal static Dictionary<string, string> Texts(string journal, int limit = 2 * 1024 * 1024, bool earlierSessions = false)
        {
            var secrets = new List<string>();
            void Hide(string value) { if (!string.IsNullOrWhiteSpace(value) && value.Trim().Length >= 3) secrets.Add(value.Trim()); }
            Hide(ClientSync.AccountName); Hide(ProfileScraper.Nickname); Hide(ProfileScraper.Uid); Hide(Environment.UserName); Hide(Environment.MachineName);
            var logs = Logs(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "logging"), limit, earlierSessions);
            // After a restart the nickname is only known from the logs of the earlier sessions.
            foreach (string log in logs.Values)
                foreach (Match found in Regex.Matches(log, @"Internally set traveler custom name to (.+?)\r?$", RegexOptions.Multiline)) Hide(found.Groups[1].Value);
            string Clean(string text) { foreach (var secret in secrets) text = Regex.Replace(text ?? "", Regex.Escape(secret), "***", RegexOptions.IgnoreCase); return text; }

            var settings = Properties.Settings.Default;
            var info = new StringBuilder();
            info.AppendLine("Kamera FR " + CurrentVersion);
            info.AppendLine("Windows : " + Environment.OSVersion.VersionString + (Environment.Is64BitOperatingSystem ? " (64 bits)" : " (32 bits)"));
            try { info.AppendLine("Résolution du jeu : " + Navigation.GetWidth() + "x" + Navigation.GetHeight()); } catch (Exception) { info.AppendLine("Résolution du jeu : inconnue (jeu non détecté)"); }
            info.AppendLine("Langue du jeu : " + (GameLanguage.IsFrench ? "FR" : "EN"));
            foreach (var name in new[] { "ScannerDelay", "ScanCharacters", "ScanWeapons", "ScanArtifacts", "ScanMaterials", "ScanProfile", "MinimumWeaponRarity", "MinimumArtifactRarity", "LogScreenshots", "TravelerName", "WandererName", "ManekinName" })
                info.AppendLine(name + " = " + settings[name]);

            var texts = new Dictionary<string, string> { ["infos.txt"] = Clean(info.ToString()), ["journal-erreurs.txt"] = Clean(journal) };
            foreach (var log in logs) texts[log.Key] = Clean(log.Value);
            return texts;
        }

        // Kamera archives its logs each time it starts: a report made after a restart needs the archived ones to show the scan.
        internal static Dictionary<string, string> Logs(string folder, int limit, bool earlierSessions)
        {
            var files = new List<string> { "InventoryKamera.log", "InventoryKamera.debug.log" };
            string archives = Path.Combine(folder, "archives");
            if (earlierSessions && Directory.Exists(archives))
                foreach (string path in Directory.GetFiles(archives, "InventoryKamera.*.debug.log")) files.Add("archives/" + Path.GetFileName(path));
            var logs = new Dictionary<string, string>();
            foreach (string file in files)
            {
                string source = Path.Combine(folder, file);
                if (!File.Exists(source)) continue;
                using (var stream = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    if (stream.Length > limit) stream.Seek(-limit, SeekOrigin.End); // the end of the log is what matters
                    using (var reader = new StreamReader(stream, Encoding.UTF8)) logs[file] = reader.ReadToEnd();
                }
            }
            return logs;
        }

        // Texts plus the captures still in the logging folder (last scan, and failed reads of earlier ones). Slow with thousands of captures: not on the interface thread.
        internal static string CreateBugReport(string journal, out int captures)
        {
            string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Kamera-rapport-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".zip");
            try { captures = CaptureUpload.Pack("logging", path, DateTime.MinValue, Texts(journal, earlierSessions: true), CaptureUpload.MaxSize, new DriveInfo(Path.GetPathRoot(path)).AvailableFreeSpace - 500L * 1024 * 1024); }
            catch { File.Delete(path); throw; } // no half-written ZIP on the Desktop
            return path;
        }
    }
}
