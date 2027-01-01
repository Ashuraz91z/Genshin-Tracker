using InventoryKamera.ui.main;
using NLog;
using System;
using System.Windows.Forms;

namespace InventoryKamera
{
	internal static class Program
	{
		private static readonly Logger Logger = LogManager.GetCurrentClassLogger();
		/// <summary>
		/// The main entry point for the application.
		/// </summary>
		[STAThread]
		private static void Main(string[] args)
		{
			System.IO.Directory.SetCurrentDirectory(AppDomain.CurrentDomain.BaseDirectory);
            if (args.Length == 3 && args[0] == Updater.Argument && int.TryParse(args[1], out int oldProcess))
            {
                try { Updater.Run(oldProcess, args[2]); }
                catch (Exception error)
                {
                    MessageBox.Show("La mise à jour n’a pas pu être installée. Votre version actuelle est conservée.\nThe update could not be installed. Your current version is kept.\n\n" + error.Message, "Kamera FR", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
                Updater.Start(args[2]);
                return;
            }
            ConfigureLogging();
            try
            {
				if (args.Length == 2 && args[0] == "--ocr")
                {
                    using (var image = new System.Drawing.Bitmap(args[1]))
                        System.IO.File.WriteAllText(args[1] + ".ocr.txt", GenshinProcesor.AnalyzeText(image, Tesseract.PageSegMode.Auto));
                    return;
                }
#if RELECTURE
                // Replay of a user's report (see Replay): without a window for scripts, or with one when a ZIP or a folder is dropped on the program.
                if (args.Length == 2 && args[0] == "--relire")
                {
                    try { Replay.Run(args[1], Replay.Names(args[1]), null); }
                    catch (Exception error) { Logger.Error(error, "Relecture impossible"); Environment.ExitCode = 1; }
                    return;
                }
#endif
                if (Environment.OSVersion.Version.Major >= 6)
					SetProcessDPIAware();

				Application.EnableVisualStyles();
				Application.SetCompatibleTextRenderingDefault(false);
#if RELECTURE
				if (args.Length == 1 && (System.IO.Directory.Exists(args[0]) || System.IO.File.Exists(args[0])))
				{
					try { Application.Run(new ReplayForm(args[0])); }
					catch (Exception error) { Logger.Error(error, "Relecture impossible"); MessageBox.Show("Ce rapport ne peut pas être relu.\n\n" + error.Message, "Kamera FR", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
					return;
				}
#endif
				Application.Run(new MainForm());
				//Application.Run(new MainUI());
            }
            catch (Exception ex)
            {
				Logger.Fatal(ex, "Main application crashed");
				MessageBox.Show("Inventory Kamera has encountered an error it was not meant to handle." +
					" Please check the application's log and/or upload it to GitHub when reporting your issue. Thanks!",
					"Application Crashed",
					MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
			Logger.Info("Application closed");
		}

        private static void ConfigureLogging()
        {
            var config = new NLog.Config.LoggingConfiguration();

			var debugFile = new NLog.Targets.FileTarget("logfile")
			{
				Layout = "${date:format=yyyy-MM-dd HH\\:mm\\:ss.fff}|${level:uppercase=true}|${logger:shortName=True}|${message:withexception=true}",
				FileName = "./logging/InventoryKamera.debug.log",
				ArchiveFileName = "logging/archives/InventoryKamera.{####}.debug.log",
				ArchiveNumbering = NLog.Targets.ArchiveNumberingMode.Date,
				ArchiveDateFormat = "yyyyMMddHHmmss",
				MaxArchiveFiles = 20,
				ConcurrentWrites = true,
				KeepFileOpen = true,
				ArchiveOldFileOnStartup = true,
				ArchiveFileKind = NLog.Targets.FilePathKind.Relative
			};

			var logFile = new NLog.Targets.FileTarget("logfile")
			{
				Layout = "${date:format=yyyy-MM-dd HH\\:mm\\:ss.fff}|${level:uppercase=true}|${logger:shortName=True}|${message:withexception=true}",
				FileName = "./logging/InventoryKamera.log",
				ArchiveFileName = "logging/archives/InventoryKamera.{####}.log",
				ArchiveNumbering = NLog.Targets.ArchiveNumberingMode.Date,
				ArchiveDateFormat = "yyyyMMddHHmmss",
				MaxArchiveFiles = 20,
				ConcurrentWrites = true,
				KeepFileOpen = true,
				ArchiveOldFileOnStartup = true,
				ArchiveFileKind = NLog.Targets.FilePathKind.Relative
			};

			var logConsole = new NLog.Targets.ConsoleTarget("logconsole")
			{
				Layout = "${date:format=yyyy-MM-dd HH\\:mm\\:ss.fff}|${level:uppercase=true}|${logger:shortName=True}|${message:withexception=true}",
			};

			config.AddRule(LogLevel.Debug, LogLevel.Fatal, logConsole);
			config.AddRule(LogLevel.Debug, LogLevel.Fatal, debugFile);
			config.AddRule(LogLevel.Info, LogLevel.Fatal, logFile);

            LogManager.Configuration = config;
        }

        // ***also dllimport of that function***
        [System.Runtime.InteropServices.DllImport("user32.dll")]
		private static extern bool SetProcessDPIAware();
	}
}