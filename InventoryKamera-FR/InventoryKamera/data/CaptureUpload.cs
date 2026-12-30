using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace InventoryKamera
{
    /// <summary>
    /// Diagnostic scan: after a scan full of errors the player can agree to run another one that keeps every capture and sends them to the site.
    /// The ZIP goes in pieces and resumes where it stopped, even after Kamera was closed.
    /// </summary>
    public static class CaptureUpload
    {
        internal const long MaxSize = 5L * 1024 * 1024 * 1024;
        private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();
        private static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenshinTracker", "KameraFR", "captures");
        private static readonly SemaphoreSlim Sending = new SemaphoreSlim(1, 1);
        private static CancellationTokenSource cancel;

        internal static volatile bool Diagnostic; // the scan in progress is a diagnostic scan
        internal static bool KeepCaptures => Diagnostic || Properties.Settings.Default.LogScreenshots;

        // Shown by the interface: "", "preparing", "sending", "waiting", "done", "cancelled" or "failed".
        internal static volatile string State = "";
        internal static volatile string Detail = "";
        internal static volatile int Percent;

        internal static async Task PrepareAndSend(DateTime scanStarted, string journal)
        {
            string id = Guid.NewGuid().ToString("N"), zip = Path.Combine(Folder, id + ".zip");
            State = "preparing"; Percent = 0; Detail = "";
            try
            {
                await Task.Run(() =>
                {
                    Directory.CreateDirectory(Folder);
                    foreach (string old in Directory.GetFiles(Folder)) File.Delete(old); // one pending diagnostic at a time
                    Pack("logging", zip, scanStarted, Diagnostics.Texts(journal, 50 * 1024 * 1024), MaxSize, new DriveInfo(Path.GetPathRoot(Folder)).AvailableFreeSpace - 500L * 1024 * 1024);
                    File.WriteAllText(Path.ChangeExtension(zip, ".json"), new JObject { ["id"] = id, ["size"] = new FileInfo(zip).Length, ["kamera"] = Diagnostics.CurrentVersion,
                        ["resolution"] = ScanReport.Resolution, ["language"] = GameLanguage.IsFrench ? "FR" : "EN", ["errors"] = ScanReport.ErrorCount, ["account"] = ClientSync.AccountId }.ToString());
                });
            }
            catch (Exception error) { Logger.Error(error, "Préparation des captures impossible"); Drop(zip); State = "failed"; Detail = error.Message; return; }
            await SendPending();
        }

        // PNG and logs of this scan only. Captures of the profile screen are left out; full-window captures can still show the UID or the Mora. Failed pieces first: they matter most if the limit is reached.
        public static int Pack(string logging, string zip, DateTime since, IDictionary<string, string> texts, long limit, long freeSpace)
        {
            string root = Path.GetFullPath(logging).TrimEnd('\\', '/');
            var files = new[] { "ocr-errors", "weapons", "artifacts", "characters", "materials" }.Select(name => Path.Combine(root, name)).Where(Directory.Exists)
                .SelectMany(folder => Directory.GetFiles(folder, "*", SearchOption.AllDirectories)).Select(path => new FileInfo(path)).Where(file => file.LastWriteTime >= since).ToList();
            long total = 1024 * 1024 + texts.Values.Sum(text => 3L * text.Length), needed = Math.Min(limit, files.Sum(file => file.Length + 400) + total);
            if (needed > freeSpace) throw new IOException("Il faut " + needed / (1024 * 1024) + " Mo libres sur le disque pour préparer l’envoi.");
            int count = 0;
            using (var archive = new ZipArchive(File.Create(zip), ZipArchiveMode.Create))
            {
                foreach (var text in texts)
                    using (var writer = new StreamWriter(archive.CreateEntry(text.Key).Open(), new UTF8Encoding(false))) writer.Write(text.Value);
                foreach (var file in files)
                {
                    if ((total += file.Length + 400) > limit) break; // 400: ZIP headers of one entry
                    using (var source = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                    using (var target = archive.CreateEntry(file.FullName.Substring(root.Length + 1).Replace('\\', '/'), CompressionLevel.NoCompression).Open())
                        source.CopyTo(target);
                    count++;
                }
            }
            return count;
        }

        // Also called at start-up: an upload cut by a closed PC goes on.
        internal static async Task SendPending()
        {
            if (!await Sending.WaitAsync(0)) return;
            string zip = null; cancel = null;
            try
            {
                string note = Directory.Exists(Folder) ? Directory.GetFiles(Folder, "*.json").FirstOrDefault() : null;
                if (note == null) return;
                zip = Path.ChangeExtension(note, ".zip");
                var information = JObject.Parse(File.ReadAllText(note));
                // Agreed to for one account: never sent under another one.
                if ((string)information["account"] != ClientSync.AccountId) { if (ClientSync.AccountId == null) { State = "waiting"; Detail = "Reconnectez-vous pour reprendre l’envoi."; } else Drop(zip); return; }
                cancel = new CancellationTokenSource(); State = "sending"; Percent = 0; Detail = "";
                for (int failures = 0; ;)
                {
                    int before = Percent;
                    try
                    {
                        await Send(zip, information, ClientSync.SendCaptures, done => Percent = done, cancel.Token);
                        Drop(zip); Percent = 100; State = "done"; return;
                    }
                    catch (UploadFailure error) when (error.StatusCode < 500 && error.StatusCode != 408 && error.StatusCode != 429)
                    {
                        if (error.StatusCode == 401 || error.StatusCode == 402) { State = "waiting"; Detail = error.Message; return; }
                        Drop(zip); State = "failed"; Detail = error.Message; return;
                    }
                    catch (Exception error) when (!cancel.IsCancellationRequested)
                    {
                        if (Percent > before) failures = 0;
                        if (++failures > 20) { State = "waiting"; Detail = "L’envoi reprendra au prochain démarrage de Kamera."; return; }
                        Logger.Warn("Envoi des captures interrompu, reprise : {0}", error.Message);
                        await Task.Delay(TimeSpan.FromSeconds(Math.Min(60, 5 * failures)), cancel.Token);
                    }
                }
            }
            catch (Exception stopped) when (zip != null && (stopped is OperationCanceledException || cancel?.IsCancellationRequested == true))
            {
                string id = Path.GetFileNameWithoutExtension(zip);
                Drop(zip); State = "cancelled";
                try { await ClientSync.SendCaptures("DELETE", "/api/captures/" + id, null, CancellationToken.None); } catch (Exception error) { Logger.Warn("Captures déjà envoyées non retirées du site (effacées automatiquement sous 7 jours) : {0}", error.Message); }
            }
            catch (Exception error) { Logger.Error(error, "Envoi des captures impossible"); State = "failed"; Detail = error.Message; }
            finally { Sending.Release(); }
        }

        internal static void Cancel() => cancel?.Cancel();

        // send(method, path, body) answers the site's JSON: a string body is JSON, a byte[] body is a piece of the file.
        public static async Task Send(string zip, JObject information, Func<string, string, object, CancellationToken, Task<JObject>> send, Action<int> progress, CancellationToken token)
        {
            string id = (string)information["id"];
            var answer = await send("POST", "/api/captures", information.ToString(), token);
            int size = (int)answer["chunk"];
            using (var file = File.OpenRead(zip))
                while ((bool?)answer["done"] != true)
                {
                    token.ThrowIfCancellationRequested();
                    long offset = (long)answer["received"];
                    if (offset < 0 || offset >= file.Length) throw new InvalidDataException("Réponse d’envoi invalide.");
                    file.Position = offset;
                    var piece = new byte[Math.Min(size, file.Length - offset)];
                    for (int read = 0; read < piece.Length;)
                    {
                        int got = await file.ReadAsync(piece, read, piece.Length - read, token);
                        if (got == 0) throw new EndOfStreamException();
                        read += got;
                    }
                    answer = await send("POST", "/api/captures/" + id + "?offset=" + offset, piece, token);
                    progress((int)(100 * (long)answer["received"] / file.Length));
                }
        }

        private static void Drop(string zip)
        {
            foreach (string path in new[] { Path.ChangeExtension(zip, ".json"), zip })
                try { File.Delete(path); } catch (Exception error) when (error is IOException || error is UnauthorizedAccessException) { Logger.Warn(error.Message); }
        }
    }
}
