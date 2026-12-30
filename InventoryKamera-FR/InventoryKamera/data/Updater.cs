using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace InventoryKamera
{
    /// <summary>
    /// One-click update. The new version is downloaded and checked, then started from a temporary folder with --apply-update:
    /// it waits for this process to end, copies itself over the installed files and opens the installed copy.
    /// </summary>
    public static class Updater
    {
        internal const string Argument = "--apply-update";
        private const string Executable = "InventoryKamera.FR.exe";
        private static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenshinTracker", "KameraFR", "update");

        // Returns the folder of the extracted, verified package.
        internal static async Task<string> Download(UpdateInfo update)
        {
            Clean();
            Directory.CreateDirectory(Folder);
            string zip = Path.Combine(Folder, "package.zip");
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            using (var client = new HttpClient { Timeout = TimeSpan.FromMinutes(15) })
            {
                client.DefaultRequestHeaders.UserAgent.ParseAdd("KameraFR/" + Diagnostics.CurrentVersion);
                using (var response = await client.GetAsync(update.Package, HttpCompletionOption.ResponseHeadersRead))
                {
                    response.EnsureSuccessStatusCode();
                    using (var target = File.Create(zip)) await response.Content.CopyToAsync(target);
                }
            }
            return await Task.Run(() => Extract(zip, update.Sha256, Path.Combine(Folder, "files")));
        }

        public static string Extract(string zip, string sha256, string destination)
        {
            using (var sha = SHA256.Create())
            using (var stream = File.OpenRead(zip))
                if (!string.Equals(BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", ""), sha256, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Le fichier téléchargé ne correspond pas à l’empreinte publiée.");
            ZipFile.ExtractToDirectory(zip, destination);
            string executable = Directory.GetFiles(destination, Executable, SearchOption.AllDirectories).FirstOrDefault();
            if (executable == null) throw new InvalidDataException("Paquet Kamera incomplet.");
            return Path.GetDirectoryName(executable);
        }

        internal static void Launch(string source)
        {
            string target = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            Process.Start(new ProcessStartInfo(Path.Combine(source, Executable), Argument + " " + Process.GetCurrentProcess().Id + " \"" + target + "\"") { UseShellExecute = true, WorkingDirectory = source });
        }

        // Runs in the new version, from the temporary folder.
        internal static void Run(int processId, string target)
        {
            try { using (var old = Process.GetProcessById(processId)) if (!old.WaitForExit(60000)) throw new IOException("L’ancienne version de Kamera ne s’est pas fermée."); }
            catch (ArgumentException) { /* already closed */ }
            Apply(AppDomain.CurrentDomain.BaseDirectory, target);
        }

        internal static void Start(string target) => Process.Start(new ProcessStartInfo(Path.Combine(target, Executable)) { UseShellExecute = true, WorkingDirectory = target });

        // Replaces the package's files only: exports, logs and anything else in the folder stay. Any failure puts every old file back.
        public static void Apply(string source, string target)
        {
            source = Path.GetFullPath(source).TrimEnd('\\', '/'); target = Path.GetFullPath(target).TrimEnd('\\', '/');
            if (!File.Exists(Path.Combine(target, Executable))) throw new DirectoryNotFoundException("Dossier de Kamera introuvable : " + target);
            string backup = Path.Combine(target, "update-backup");
            if (Directory.Exists(backup)) Directory.Delete(backup, true);
            var files = Directory.GetFiles(source, "*", SearchOption.AllDirectories).Select(file => file.Substring(source.Length + 1)).ToList();
            var done = new System.Collections.Generic.List<string>();
            try
            {
                foreach (string file in files)
                {
                    string installed = Path.Combine(target, file), saved = Path.Combine(backup, file);
                    Directory.CreateDirectory(Path.GetDirectoryName(installed));
                    if (File.Exists(installed)) { Directory.CreateDirectory(Path.GetDirectoryName(saved)); Retry(() => File.Move(installed, saved)); }
                    done.Add(file);
                    File.Copy(Path.Combine(source, file), installed);
                }
            }
            catch
            {
                foreach (string file in done)
                {
                    string installed = Path.Combine(target, file), saved = Path.Combine(backup, file);
                    if (File.Exists(installed)) File.Delete(installed);
                    if (File.Exists(saved)) File.Move(saved, installed);
                }
                throw;
            }
            try { if (Directory.Exists(backup)) Directory.Delete(backup, true); } catch (Exception error) when (error is IOException || error is UnauthorizedAccessException) { }
        }

        // An antivirus or the closing process can hold a file for a moment.
        private static void Retry(Action action)
        {
            for (int attempt = 0; ; attempt++)
                try { action(); return; }
                catch (IOException) when (attempt < 20) { Thread.Sleep(250); }
        }

        // The temporary copy cannot delete itself: the installed version does it at its next start.
        internal static void Clean()
        {
            try { if (Directory.Exists(Folder)) Directory.Delete(Folder, true); } catch (Exception error) when (error is IOException || error is UnauthorizedAccessException) { }
        }
    }
}
