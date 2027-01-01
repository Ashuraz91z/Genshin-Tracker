using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace InventoryKamera
{
    // Interface WebView2 (ui/web/kamera.html) posée par-dessus l'interface WinForms, qui reste en place dessous :
    // le scan continue d'écrire dans les mêmes contrôles, ce pont recopie leur état dans la page et
    // renvoie les actions de la page vers ces contrôles. Sans runtime WebView2, l'interface WinForms reste affichée.
    public partial class MainForm
    {
        private readonly Dictionary<string, Button> webButtons = new Dictionary<string, Button>();
        private readonly Dictionary<string, int> webLogLength = new Dictionary<string, int>();
        private readonly Dictionary<string, Image> webImages = new Dictionary<string, Image>();
        private bool connectionEditing;
        private WebView2 web;
        private UpdateInfo update;
        private bool updateChecked, updating, reporting;
        private Timer webTimer;
        private string lastWebState;

        [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        // Réglages liés aux contrôles WinForms : on lit et écrit le réglage directement, car la liaison d'un contrôle
        // posé sur un onglet jamais affiché ne s'active pas.
        private Dictionary<string, KeyValuePair<string, Control>> BoundSettings() => new Dictionary<string, KeyValuePair<string, Control>>
        {
            ["scanCharacters"] = Bound("ScanCharacters", Characters_CheckBox), ["scanWeapons"] = Bound("ScanWeapons", Weapons_CheckBox),
            ["scanArtifacts"] = Bound("ScanArtifacts", Artifacts_Checkbox), ["scanMaterials"] = Bound("ScanMaterials", Materials_CheckBox),
            ["scanDevItems"] = Bound("ScanCharDevItems", CharDevItems_CheckBox), ["equipWeapons"] = Bound("EquipWeapons", EquipWeaponsCheckBox),
            ["equipArtifacts"] = Bound("EquipArtifacts", EquipArtifactsCheckBox), ["logScreenshots"] = Bound("LogScreenshots", LogScreenshotsCheckBox),
            ["weaponRarity"] = Bound("MinimumWeaponRarity", WeaponRarityControl), ["artifactRarity"] = Bound("MinimumArtifactRarity", ArtifactRarityControl),
            ["weaponLevel"] = Bound("MinimumWeaponLevel", MinimumWeaponLevelControl), ["artifactLevel"] = Bound("MinimumArtifactLevel", numericUpDown1),
            ["travelerName"] = Bound("TravelerName", travelerNameTextBox), ["wandererName"] = Bound("WandererName", wandererNameTextBox),
            ["scanProfile"] = Bound("ScanProfile", null), ["manekinName"] = Bound("ManekinName", null),
        };
        private static KeyValuePair<string, Control> Bound(string setting, Control control) => new KeyValuePair<string, Control>(setting, control);

        private void StyleWindowFrame()
        {
            try
            {
                int on = 1; DwmSetWindowAttribute(Handle, 20, ref on, 4);                                  // barre de titre sombre
                int caption = Night.R | Night.G << 8 | Night.B << 16; DwmSetWindowAttribute(Handle, 35, ref caption, 4); // Windows 11
                int text = Ink.R | Ink.G << 8 | Ink.B << 16; DwmSetWindowAttribute(Handle, 36, ref text, 4);
                int border = Line.R | Line.G << 8 | Line.B << 16; DwmSetWindowAttribute(Handle, 34, ref border, 4);
                int round = 2; DwmSetWindowAttribute(Handle, 33, ref round, 4);
            }
            catch (Exception error) when (error is DllNotFoundException || error is EntryPointNotFoundException) { }
        }

        private async void StartWebInterface()
        {
            StyleWindowFrame();
            string html;
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("InventoryKamera.kamera.html"))
            {
                if (stream == null) { Logger.Warn("kamera.html absent, interface classique conservée"); return; }
                using (var reader = new StreamReader(stream)) html = reader.ReadToEnd();
            }
            try
            {
                // Le paquet NuGet ne pose que le chargeur x86 à la racine ; l'exe AnyCPU tourne en 64 bits.
                var loader = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "runtimes", Environment.Is64BitProcess ? "win-x64" : "win-x86", "native");
                if (File.Exists(Path.Combine(loader, "WebView2Loader.dll"))) CoreWebView2Environment.SetLoaderDllFolderPath(loader);
                CoreWebView2Environment.GetAvailableBrowserVersionString();
                web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Night };
                Controls.Add(web); web.BringToFront();
                var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenshinTracker", "KameraFR", "WebView2");
                var environment = await CoreWebView2Environment.CreateAsync(null, folder);
                await web.EnsureCoreWebView2Async(environment);
                var core = web.CoreWebView2;
#if DEBUG
                core.Settings.AreDevToolsEnabled = true;
#else
                core.Settings.AreDevToolsEnabled = false;
#endif
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.IsPasswordAutosaveEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;
                bool loaded = false;
                core.NavigationStarting += (s, e) => { if (loaded) { e.Cancel = true; OpenExternal(e.Uri); } };
                core.NavigationCompleted += (s, e) => { loaded = true; web.Focus(); };
                core.NewWindowRequested += (s, e) => { e.Handled = true; OpenExternal(e.Uri); };
                // Vidéo de démonstration du guide : servie depuis le dossier assets, à côté de l'exécutable.
                var assets = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets");
                if (Directory.Exists(assets)) core.SetVirtualHostNameToFolderMapping("kamera.assets", assets, CoreWebView2HostResourceAccessKind.Allow);
                core.WebMessageReceived += OnWebMessage;
                core.NavigateToString(html);
            }
            catch (Exception error)
            {
                Logger.Warn(error, "WebView2 indisponible, interface classique conservée");
                if (web != null) { Controls.Remove(web); web.Dispose(); web = null; }
            }
        }

        private static void OpenExternal(string uri)
        {
            if (Uri.TryCreate(uri, UriKind.Absolute, out var target) && (target.Scheme == Uri.UriSchemeHttps || target.Scheme == Uri.UriSchemeHttp))
                Process.Start(new ProcessStartInfo(target.AbsoluteUri) { UseShellExecute = true });
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            JObject message;
            try { message = JObject.Parse(e.WebMessageAsJson); } catch (JsonException) { return; }
            var id = (string)message["id"];
            try
            {
                switch ((string)message["cmd"])
                {
                    case "ready":
                        if (!updateChecked) { updateChecked = true; System.Threading.Tasks.Task.Run(async () => { Updater.Clean(); update = await Diagnostics.CheckForUpdate(); }); System.Threading.Tasks.Task.Run(() => CaptureUpload.SendPending()); }
                        lastWebState = null; webLogLength.Clear(); webImages.Clear(); PushWebState();
                        if (webTimer == null)
                        {
                            // ponytail: relevé de l'état toutes les 150 ms, des événements par contrôle si ça coûte un jour.
                            webTimer = new Timer { Interval = 150 }; webTimer.Tick += (s, a) => PushWebState(); webTimer.Start();
                            FormClosed += (s, a) => webTimer.Dispose();
                        }
                        break;
                    case "click": ClickFromWeb(id); break;
                    case "set": SetFromWeb(id, message["value"]); break;
                    case "key": KeyFromWeb(id, (int?)message["vk"] ?? 0); break;
                    case "onboardingDone": OnboardingDone = true; break;
                    case "newsSeen": SeenVersion = Diagnostics.CurrentVersion; break;
                }
            }
            catch (Exception error)
            {
                Logger.Error(error, "Action de l'interface impossible : {0}", id);
                UserInterface.Trace("Action impossible (" + id + ") : " + error.Message);
            }
            PushWebState();
        }

        // PerformClick ignore les boutons d'un onglet masqué : on appelle OnClick, en respectant Enabled.
        private static readonly MethodInfo onClick = typeof(Control).GetMethod("OnClick", BindingFlags.Instance | BindingFlags.NonPublic);
        private static void Press(Button button) { if (button != null && button.Enabled) onClick.Invoke(button, new object[] { EventArgs.Empty }); }

        private void ClickFromWeb(string id)
        {
            switch (id)
            {
                case "scan": Press(StartScan_Button); break;
                case "diagnosticScan":
                    if (running || CaptureUpload.State == "preparing" || CaptureUpload.State == "sending" || ClientSync.AccountId == null) break;
                    CaptureUpload.Diagnostic = true; CaptureUpload.State = "";
                    Press(StartScan_Button);
                    if (!running) CaptureUpload.Diagnostic = false; // the scan did not start
                    break;
                case "cancelCapture": CaptureUpload.Cancel(); break;
                case "browseOutput": Press(FileSelectButton); break;
                case "exportOptimizer": Press(ManualExportButton); break;
                case "changeAccount": Press(changeAccountButton); break;
                case "cancelChange": Press(cancelConnectionButton); break;
                case "gameProcess": updateExecutablesToolStripMenuItem_Click(this, EventArgs.Empty); break;
                case "referential": DatabaseUpdateMenuItem_Click(this, EventArgs.Empty); break;
                case "openUpdate": InstallUpdate(); break;
                case "reportBug": ReportBug(); break;
                case "signOut":
                    if (running || connectionBusy) { UserInterface.Trace("Attendez la fin du scan ou de la connexion avant de vous déconnecter."); break; }
                    ClientSync.SignOut();
                    accountSummary.Text = "Connectez-vous pour afficher les données enregistrées sur le site. Aucun inventaire n’a encore été chargé.";
                    accountCharacters.Rows.Clear(); accountHistory.Text = "Les derniers scans reçus par le site apparaîtront ici.";
                    UpdateConnectionView(false);
                    break;
                default: if (id != null && webButtons.TryGetValue(id, out var button)) Press(button); break;
            }
        }

        private async void ReportBug()
        {
            if (reporting) return;
            if (running) { Notice("bad", "Scan en cours", "Attendez la fin du scan, ou arrêtez-le avec Entrée, puis signalez le bug : ses photos seront dans le rapport."); return; }
            reporting = true;
            try
            {
                Notice("ok", "Préparation du rapport", "Kamera rassemble les journaux et les photos du dernier scan. Cela peut prendre quelques minutes.");
                string journal = ErrorLog_TextBox.Text;
                int captures = 0;
                string zip = await System.Threading.Tasks.Task.Run(() => Diagnostics.CreateBugReport(journal, out captures));
                if (IsDisposed) return;
                long size = new FileInfo(zip).Length;
                Process.Start(new ProcessStartInfo("explorer.exe", "/select,\"" + zip + "\"") { UseShellExecute = true });
                OpenExternal(ClientSync.SiteUrl + "/aide?kamera=" + Diagnostics.CurrentVersion + "#contact");
                Notice("ok", "Rapport prêt sur le Bureau", (captures == 0
                    ? "Il ne contient aucune photo : pour en ajouter, activez « Garder les captures » dans Options et refaites un scan. "
                    : captures + " photo(s) incluse(s), " + Math.Max(1, size / (1024 * 1024)) + " Mo. Votre pseudo, votre UID ou vos moras peuvent apparaître sur certaines. ")
                    + "Joignez ce fichier ZIP au formulaire du site" + (size > 10 * 1024 * 1024 ? ", après vous être connecté à votre compte (obligatoire au-delà de 10 Mo)." : ".")
                    + " Dans les journaux, pseudo, UID et noms du PC sont masqués.");
            }
            catch (Exception error)
            {
                Logger.Error(error, "Rapport de bug impossible");
                Notice("bad", "Rapport impossible", error.Message);
            }
            finally { reporting = false; }
        }

        private async void InstallUpdate()
        {
            if (update == null || updating) return;
            if (update.Package == null) { OpenExternal(update.Url); return; }
            updating = true;
            try
            {
                Notice("ok", "Mise à jour " + update.Version, "Téléchargement en cours. Kamera se fermera puis se rouvrira tout seul.");
                string source = await Updater.Download(update);
                while (running || connectionBusy) await System.Threading.Tasks.Task.Delay(1000); // never cut a scan
                if (IsDisposed) return;
                Updater.Launch(source);
                Close();
            }
            catch (Exception error)
            {
                Logger.Error(error, "Mise à jour impossible");
                Notice("bad", "Mise à jour impossible", error.Message + " La page de téléchargement s’ouvre : vous pouvez l’installer à la main.");
                OpenExternal(update.Url);
            }
            finally { updating = false; }
        }

        private void SetFromWeb(string id, JToken value)
        {
            var settings = Properties.Settings.Default;
            if (id != null && BoundSettings().TryGetValue(id, out var bound))
            {
                var current = settings[bound.Key];
                object typed = Convert.ChangeType((object)value?.ToObject<object>() ?? "", current.GetType(), System.Globalization.CultureInfo.InvariantCulture);
                if (bound.Value is NumericUpDown number) { typed = Math.Max(number.Minimum, Math.Min(number.Maximum, (decimal)typed)); number.Value = (decimal)typed; }
                else if (bound.Value is CheckBox check) check.Checked = (bool)typed;
                else if (bound.Value != null) bound.Value.Text = (string)typed;
                settings[bound.Key] = typed;
                return;
            }
            switch (id)
            {
                case "password": connectionPassword.Text = (string)value ?? ""; break;
                case "accountName": connectionName.Text = (string)value ?? ""; break;
                case "siteAddress": siteAddress.Text = (string)value ?? ""; break;
                case "pairingCode": pairingCode.Text = (string)value ?? ""; break;
                case "outputPath": OutputPath_TextBox.Text = (string)value ?? ""; settings.OutputPath = OutputPath_TextBox.Text; break;
                case "uiLanguage": UiLanguage = (string)value; break;
                case "language": Language_ComboBox.SelectedItem = (string)value == "EN" ? "EN" : "FR"; break;
                case "delay":
                    int delay = Math.Max(ScannerDelay_TrackBar.Minimum, Math.Min(ScannerDelay_TrackBar.Maximum, (int)value));
                    ScannerDelay_TrackBar.Value = delay; settings.ScannerDelay = delay; break;
            }
        }

        // Langue de l'interface web, séparée de la langue du jeu ; par défaut celle de Windows.
        private static readonly string UiLanguageFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenshinTracker", "KameraFR", "ui-language.txt");
        private static string uiLanguage;
        private static string UiLanguage
        {
            get
            {
                if (uiLanguage != null) return uiLanguage;
                try { if (File.Exists(UiLanguageFile)) return uiLanguage = File.ReadAllText(UiLanguageFile).Trim() == "en" ? "en" : "fr"; } catch (IOException) { } catch (UnauthorizedAccessException) { }
                return uiLanguage = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "fr" ? "fr" : "en";
            }
            set
            {
                uiLanguage = value == "en" ? "en" : "fr";
                try { Directory.CreateDirectory(Path.GetDirectoryName(UiLanguageFile)); File.WriteAllText(UiLanguageFile, uiLanguage); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            }
        }

        // Premier lancement : le guide de démarrage s'affiche une fois, puis reste accessible depuis le menu latéral.
        private static readonly string OnboardingFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenshinTracker", "KameraFR", "onboarding-done.txt");
        private static bool? onboardingDone;
        private static bool OnboardingDone
        {
            get
            {
                if (onboardingDone == null) { try { onboardingDone = File.Exists(OnboardingFile); } catch (IOException) { onboardingDone = false; } }
                return onboardingDone.Value;
            }
            set
            {
                onboardingDone = value;
                try { Directory.CreateDirectory(Path.GetDirectoryName(OnboardingFile)); File.WriteAllText(OnboardingFile, "1"); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            }
        }

        // Nouveautés : affichées une fois après chaque mise à jour.
        private static readonly string SeenVersionFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenshinTracker", "KameraFR", "seen-version.txt");
        private static string seenVersion;
        private static string SeenVersion
        {
            get
            {
                if (seenVersion == null) { try { seenVersion = File.Exists(SeenVersionFile) ? File.ReadAllText(SeenVersionFile).Trim() : ""; } catch (Exception error) when (error is IOException || error is UnauthorizedAccessException) { seenVersion = ""; } }
                return seenVersion;
            }
            set
            {
                seenVersion = value;
                try { Directory.CreateDirectory(Path.GetDirectoryName(SeenVersionFile)); File.WriteAllText(SeenVersionFile, value); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            }
        }

        private void KeyFromWeb(string id, int key)
        {
            var box = id == "inventory" ? inventoryToolStripTextBox : id == "character" ? characterToolStripTextBox : id == "slot1" ? slot1StripTextBox : null;
            if (box != null && key > 0) OptionsMenuItem_KeyDown(box, new KeyEventArgs((Keys)key));
        }

        private static JObject Tone(Label label, Color neutral)
        {
            var result = new JObject { ["text"] = label?.Text ?? "" };
            if (label != null && label.ForeColor != neutral) result["ok"] = label.ForeColor != Color.Salmon;
            return result;
        }

        private void Notice(string kind, string title, string text)
        {
            web?.CoreWebView2?.PostWebMessageAsJson(new JObject { ["type"] = "notice", ["kind"] = kind, ["title"] = title, ["text"] = text }.ToString(Formatting.None));
        }

        // Profil et monnaies lus pendant le scan ; une clé absente = pas encore lue.
        private static JObject ProfileState()
        {
            var profile = new JObject();
            void Put(string name, object value) { if (value != null) profile[name] = JToken.FromObject(value); }
            Put("name", ProfileScraper.Nickname); Put("uid", ProfileScraper.Uid); Put("ar", ProfileScraper.AdventureRank); Put("wl", ProfileScraper.WorldLevel);
            foreach (var pair in new Dictionary<string, string> { ["Mora"] = "mora", ["Primogem"] = "primogem", ["AcquaintFate"] = "acquaint",
                ["IntertwinedFate"] = "intertwined", ["MasterlessStarglitter"] = "starglitter", ["MasterlessStardust"] = "stardust" })
                if (ProfileScraper.Currencies.TryGetValue(pair.Key, out int count)) profile[pair.Value] = count;
            return profile;
        }

        private void PushWebState()
        {
            var core = web?.CoreWebView2;
            if (core == null || IsDisposed) return;
            var settings = Properties.Settings.Default;
            var values = new JObject();
            foreach (var bound in BoundSettings()) values[bound.Key] = JToken.FromObject(settings[bound.Value.Key] ?? "");
            values["outputPath"] = OutputPath_TextBox.Text;
            values["siteAddress"] = siteAddress.Text; values["accountName"] = connectionName.Text; values["pairingCode"] = pairingCode.Text;
            values["delay"] = ScannerDelay_TrackBar.Value.ToString();
            values["language"] = GameLanguage.IsFrench ? "FR" : "EN";
            values["uiLanguage"] = UiLanguage;
            JArray Range(NumericUpDown n) => new JArray(n.Minimum, n.Maximum);
            Func<string, bool> enabled = name => webButtons.TryGetValue(name, out var b) && b.Enabled;
            var rows = new JArray(accountCharacters.Rows.Cast<DataGridViewRow>().Where(r => !r.IsNewRow)
                .Select(r => new JArray(r.Cells.Cast<DataGridViewCell>().Select(c => c.Value == null ? "–" : c.Value.ToString()))));
            var state = new JObject
            {
                ["version"] = Assembly.GetExecutingAssembly().GetName().Version.ToString(3),
                ["running"] = running,
                ["updating"] = updating,
                ["scanErrors"] = ScanReport.ErrorCount, ["resolution"] = ScanReport.Resolution,
                ["onboarded"] = OnboardingDone,
                ["update"] = update == null ? JValue.CreateNull() : (JToken)new JObject { ["version"] = update.Version, ["url"] = update.Url, ["notes"] = update.Notes },
                ["latest"] = Diagnostics.LatestVersion, ["news"] = SeenVersion != Diagnostics.CurrentVersion,
                ["capture"] = new JObject { ["state"] = CaptureUpload.State, ["detail"] = CaptureUpload.Detail, ["percent"] = CaptureUpload.Percent },
                ["profile"] = ProfileState(),
                ["status"] = Tone(ProgramStatus_Label, Color.Empty),
                ["syncProgress"] = Tone(syncProgressLabel, Muted),
                ["hint"] = localScanHint.Text,
                ["counts"] = new JObject
                {
                    ["characters"] = CharactersScanned_Label.Text, ["weapons"] = WeaponsScannedCount_Label.Text, ["weaponsMax"] = WeaponsMax_Labell.Text,
                    ["artifacts"] = ArtifactsScanned_Label.Text, ["artifactsMax"] = ArtifactsMax_Label.Text,
                },
                ["settings"] = values,
                ["ranges"] = new JObject
                {
                    ["weaponRarity"] = Range(WeaponRarityControl), ["artifactRarity"] = Range(ArtifactRarityControl),
                    ["weaponLevel"] = Range(MinimumWeaponLevelControl), ["artifactLevel"] = Range(numericUpDown1),
                },
                ["keys"] = new JObject { ["inventory"] = inventoryToolStripTextBox.Text, ["character"] = characterToolStripTextBox.Text, ["slot1"] = slot1StripTextBox.Text },
                ["enabled"] = new JObject
                {
                    ["login"] = enabled("login"), ["pair"] = enabled("pair"), ["retry"] = enabled("retry"), ["refreshAccount"] = enabled("refreshAccount"),
                    ["sendFile"] = enabled("sendFile"), ["exportOptimizer"] = ManualExportButton.Enabled,
                },
                ["account"] = new JObject
                {
                    ["name"] = ClientSync.AccountName, ["site"] = ClientSync.SiteUrl, ["rejected"] = ClientSync.AccessRejected, ["editing"] = connectionEditing,
                    ["syncStatus"] = Tone(syncStatusLabel, Muted), ["summary"] = accountSummary.Text, ["rows"] = rows, ["history"] = accountHistory.Text,
                },
            };
            var json = state.ToString(Formatting.None);
            if (json != lastWebState) { lastWebState = json; core.PostWebMessageAsJson("{\"type\":\"state\",\"state\":" + json + "}"); }

            foreach (var log in new[] { new { Id = "error", Box = ErrorLog_TextBox }, new { Id = "gear", Box = ArtifactOutput_TextBox }, new { Id = "character", Box = CharacterOutput_TextBox } })
            {
                int length = log.Box.TextLength; webLogLength.TryGetValue(log.Id, out int sent);
                if (length == sent && webLogLength.ContainsKey(log.Id)) continue;
                bool reset = length < sent || !webLogLength.ContainsKey(log.Id);
                var text = log.Box.Text;
                text = reset ? text.Substring(Math.Max(0, text.Length - 60000)) : text.Substring(sent);
                webLogLength[log.Id] = length;
                core.PostWebMessageAsJson(new JObject { ["type"] = "log", ["id"] = log.Id, ["reset"] = reset, ["text"] = text.Replace("\r\n", "\n") }.ToString(Formatting.None));
            }

            foreach (var picture in new[] { new { Id = "gear", Box = GearPictureBox }, new { Id = "name", Box = CharacterName_PictureBox }, new { Id = "level", Box = CharacterLevel_PictureBox },
                new { Id = "t0", Box = CharacterTalent1_PictureBox }, new { Id = "t1", Box = CharacterTalent2_PictureBox }, new { Id = "t2", Box = CharacterTalent3_PictureBox } })
            {
                var image = picture.Box.Image;
                if (webImages.TryGetValue(picture.Id, out var shown) && ReferenceEquals(shown, image)) continue;
                webImages[picture.Id] = image;
                string source = null;
                if (image != null)
                {
                    try { using (var buffer = new MemoryStream()) { image.Save(buffer, ImageFormat.Png); source = "data:image/png;base64," + Convert.ToBase64String(buffer.ToArray()); } }
                    catch (Exception error) when (error is ExternalException || error is ArgumentException || error is InvalidOperationException) { continue; }
                }
                core.PostWebMessageAsJson(new JObject { ["type"] = "image", ["id"] = picture.Id, ["src"] = source }.ToString(Formatting.None));
            }
        }
    }
}
