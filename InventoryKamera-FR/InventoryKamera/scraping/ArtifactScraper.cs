using Accord.Imaging;
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using static InventoryKamera.Artifact;

namespace InventoryKamera
{
    internal class ArtifactScraper : InventoryScraper
	{
		private static readonly NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();

		public ArtifactScraper()
		{
			inventoryPage = InventoryPage.Artifacts;
            SortByLevel = Properties.Settings.Default.MinimumArtifactLevel > 0;
        }

        public void ScanArtifacts(int count = 0)
		{
			// Get Max artifacts from screen
			int artifactCount = count == 0 ? ScanItemCount() : count;
			int page = 1;
			var (rectangles, cols, rows) = GetPageOfItems(page);
			int fullPage = cols * rows;
			int totalRows = (int)Math.Ceiling(artifactCount / (decimal)cols);
			int cardsQueued = 0;
			int rowsQueued = 0;
			UserInterface.SetArtifact_Max(artifactCount);

			StopScanning = false;

			Logger.Info("Found {0} for artifact count.", artifactCount);

			ClearFilters();

			//if (SortByLevel)
			//{
			//	Logger.Debug("Sorting by level to optimize total scan time");
			//	// Check if sorted by level
			//	// If not, sort by level
			//	if (CurrentSortingMethod() != "level")
			//	{
			//		Logger.Debug("Not already sorting by level...");
			//		Navigation.SetCursor(
			//			X: (int)(230 / 1280.0 * Navigation.GetWidth()),
			//			Y: (int)(680 / 720.0 * Navigation.GetHeight()));
			//		Navigation.Click();
			//		Navigation.Wait();
			//		Navigation.SetCursor(
			//			X: (int)(250 / 1280.0 * Navigation.GetWidth()),
			//			Y: (int)(615 / 720.0 * Navigation.GetHeight()));
			//		Navigation.Click();
			//		Navigation.Wait();
			//	}
			//	Logger.Debug("Inventory is sorted by level.");
			//}
			//else
			//{
			//	Logger.Debug("Sorting by quality to scan all artifacts matching quality filter.");
			//	// Check if sorted by quality
			//	if (CurrentSortingMethod() != "quality")
			//	{
			//		Logger.Debug("Not already sorting by quality...");
			//		// If not, sort by quality
			//		Navigation.SetCursor(
			//			X: (int)(230 / 1280.0 * Navigation.GetWidth()),
			//			Y: (int)(680 / 720.0 * Navigation.GetHeight()));
			//		Navigation.Click();
			//		Navigation.Wait();
			//		Navigation.SetCursor(
			//			X: (int)(250 / 1280.0 * Navigation.GetWidth()),
			//			Y: (int)(645 / 720.0 * Navigation.GetHeight()));
			//		Navigation.Click();
			//		Navigation.Wait();
			//	}
			//	Logger.Debug("Inventory is sorted by quality");
			//}

			// Go through artifact list
			while (cardsQueued < artifactCount)
			{
				Logger.Debug("Scanning artifact page {0}", page);
				Logger.Debug("Located {0} possible item locations on page.", rectangles.Count);

				int cardsRemaining = artifactCount - cardsQueued;
				// Go through each "page" of items and queue. In the event that not a full page of
				// items are scrolled to, offset the index of rectangle to start clicking from
				for (int i = cardsRemaining < fullPage ? ( rows - ( totalRows - rowsQueued ) ) * cols : 0; i < rectangles.Count; i++)
				{
					Rectangle item = rectangles[i];
					Navigation.SetCursor(item.Center().X, item.Center().Y);
					Navigation.Click();
					Navigation.SystemWait(Navigation.Speed.SelectNextInventoryItem);

					// Queue card for scanning
					QueueScan(cardsQueued);
					cardsQueued++;
					if (cardsQueued >= artifactCount || StopScanning)
					{
						if (StopScanning) Logger.Info("Stopping artifact scan based on filtering");
						else Logger.Info("Stopping artifact scan based on scans queued ({0} of {1})", cardsQueued, artifactCount);
						return;
					}
				}

				Logger.Debug("Finished queuing page of artifacts. Scrolling...");

				rowsQueued += rows;

				// Page done, now scroll
				// If the number of remaining scans is shorter than a full page then
				// only scroll a few rows
				if (totalRows - rowsQueued <= rows)
				{
					for (int i = 0; i < 10 * ( totalRows - rowsQueued ) - 1; i++)
					{
						Navigation.Scroll(Navigation.Direction.DOWN, 1);
						Navigation.Wait(1);
					}
					Navigation.SystemWait(Navigation.Speed.Fast);
				}
				else
				{

                    for (int i = 0; i < 10 * rows - 1; i++)
					{
						Navigation.Scroll(Navigation.Direction.DOWN, 1);
						Navigation.Wait(1);
					}
                    // Scroll back one to keep it from getting too crazy
                    if (page % 12 == 0)
                    {
						Logger.Debug("Scrolled back one");
						Navigation.Scroll(Navigation.Direction.UP, 1);
						Navigation.Wait(1);
                    }
                    Navigation.SystemWait(Navigation.Speed.Fast);
				}
				++page;
				(rectangles, cols, rows) = GetPageOfItems(page, acceptLess: totalRows - rowsQueued <= fullPage);
			}
		}

        private void ClearFilters()
        {

            using (var x = Navigation.CaptureRegion(
                x: (int)((Navigation.IsNormal ? 0.0750 : 0.0757) * Navigation.GetWidth()),
                y: (int)((Navigation.IsNormal ? 0.8522 : 0.8678) * Navigation.GetHeight()),
                width: (int)((Navigation.IsNormal ? 0.2244 : 0.2236) * Navigation.GetWidth()),
                height: (int)((Navigation.IsNormal ? 0.0422 : 0.0367) * Navigation.GetHeight())))
            {
                //Navigation.DisplayBitmap(x);
				var t = GenshinProcesor.AnalyzeText(x).Trim().ToLower();
				if (t != null && t.Contains("filter"))
				{
					Navigation.ClearArtifactFilters();
				}
            }
        }

        /// <summary>The zones read on an item card, in the order CatalogueFromBitmapsAsync expects; the card itself comes last.</summary>
        internal List<Bitmap> Split(Bitmap card)
		{
            Bitmap name, gearSlot, mainStat, subStats, level, equipped, locked;

			name = GetItemNameBitmap(card);
			int shift = ElixirShift(card);
			locked = GetLockedBitmap(card, shift: shift);
			equipped = GetEquippedBitmap(card);
			gearSlot = GetGearSlotBitmap(card);
			mainStat = GetMainStatBitmap(card);
			level = GetLevelBitmap(card, shift);
			subStats = GetSubstatsBitmap(card, shift);


			//Navigation.DisplayBitmap(name);
			//Navigation.DisplayBitmap(locked);
			//Navigation.DisplayBitmap(equipped);
			//Navigation.DisplayBitmap(mainStat);
			//Navigation.DisplayBitmap(subStats);
			//Navigation.DisplayBitmap(level);

			// Separate to all pieces of artifact and add to pics
			return new List<Bitmap>
			{
				name, //0
				gearSlot,
				mainStat,
				level,
				subStats,
				equipped, //5
				locked,
				card
			};
        }

        public async void QueueScan(int id)
		{
			List<Bitmap> artifactImages = Split(GetItemCard());
			Bitmap name = artifactImages[0], level = artifactImages[3];

            bool belowRarity = GetRarity(name) < Properties.Settings.Default.MinimumArtifactRarity;
            int levelRead = ScanArtifactLevel(level);
            // An unreadable level (-1) on a real artifact goes on to the worker, which reports it instead of losing the piece silently.
            bool belowLevel = levelRead < Properties.Settings.Default.MinimumArtifactLevel && (levelRead >= 0 || !HasLevelBadge(level));
            StopScanning = (SortByLevel && belowLevel) || (!SortByLevel && belowRarity);

			if (StopScanning || belowRarity || belowLevel)
            {
				artifactImages.ForEach(i => i.Dispose());
				return;
            }
            // Send images to Worker Queue
            InventoryKamera.workerQueue.Enqueue(new OCRImageCollection(artifactImages, "artifact", id));
        }

        // Artifacts made with a Sanctifying Elixir show a purple banner under the stars, which pushes level, lock and substats down.
        private static int ElixirShift(Bitmap card)
        {
            Color banner = card.GetPixel((int)(card.Width * 0.95), (int)(card.Width * 0.62));
            return banner.B - banner.G > 30 ? (int)(card.Width * 0.078) : 0;
        }

        private Bitmap GetSubstatsBitmap(Bitmap card, int shift)
        {
            return GenshinProcesor.CopyBitmap(card,new Rectangle(
				x:(int)(card.Width * 0.0911),
				y:(int)(card.Height * (Navigation.IsNormal ? 0.4216 : 0.3682)) + shift,
				width:(int)(card.Width * 0.8097),
				height:(int)(card.Height * (Navigation.IsNormal ? 0.1841 : 0.1573))));
        }

        private Bitmap GetMainStatBitmap(Bitmap card)
        {
			return GenshinProcesor.CopyBitmap(card, new Rectangle(
				x: (int)(card.Width * 0.0405),
				y: (int)(card.Height * (Navigation.IsNormal ? 0.1722 : 0.1477)),
				width: (int)(card.Width * 0.56), // FR labels ("Bonus de DGT Électro") overflow the old 0.4555
				height: (int)(card.Height * (Navigation.IsNormal ? 0.0416 : 0.0416))));
        }

        private Bitmap GetLevelBitmap(Bitmap card, int shift)
        {
            return GenshinProcesor.CopyBitmap(card, new Rectangle(
                x: (int)(card.Width * 0.0506),
                y: (int)(card.Height * (Navigation.IsNormal ? 0.3634 : 0.3197)) + shift,
                width: (int)(card.Width * 0.1417),
                height: (int)(card.Height * (Navigation.IsNormal ? 0.0416 : 0.0347))));
        }

        private Bitmap GetGearSlotBitmap(Bitmap card)
        {
            return GenshinProcesor.CopyBitmap(card, new Rectangle(
                x: (int)(card.Width * 0.0405),
                y: (int)(card.Height * (Navigation.IsNormal ? 0.07720 : 0.0663)),
                width: (int)(card.Width * 0.4757),
                height: (int)(card.Height * (Navigation.IsNormal ? 0.0475 : 0.0809))));
        }

        public static async Task<Artifact> CatalogueFromBitmapsAsync(List<Bitmap> bm, int id)
		{
			// Init Variables
			string gearSlot = null;
			string mainStat = null;
			string setName = null;
			string equippedCharacter = null;
			List<SubStat> subStats = new List<SubStat>();
			int rarity = 0;
			int level = 0;
			bool _lock = false;

			if (bm == null || bm.Count < 7) throw new ArgumentException("Capture d’artéfact incomplète : 7 zones sont attendues.");
            if (bm.Count >= 7)
			{
				int a_name = 0; int a_gearSlot = 1; int a_mainStat = 2; int a_level = 3; int a_subStats = 4; int a_equippedCharacter = 5; int a_lock = 6;
				// Get Rarity
				rarity = GetRarity(bm[a_name]);

				// Check for equipped color
				Color equippedColor = Color.FromArgb(255, 255, 231, 187);
				Color equippedStatus = bm[a_equippedCharacter].GetPixel(5, 5);
				bool b_equipped = GenshinProcesor.CompareColors(equippedColor, equippedStatus);

				// Check for lock color
				Color lockedColor = Color.FromArgb(255, 70, 80, 100); // Dark area around red lock
				Color lockStatus = bm[a_lock].GetPixel(10, 10);
				_lock = GenshinProcesor.CompareColors(lockedColor, lockStatus);

				// Improved Scanning using multi threading
				List<Task> tasks = new List<Task>();

				var taskGear  = Task.Run(() => gearSlot = ScanArtifactGearSlot(bm[a_gearSlot]));
				var taskMain  = taskGear.ContinueWith( (antecedent) => mainStat = ScanArtifactMainStat(bm[a_mainStat], antecedent.Result));
				var taskLevel = Task.Run(() => level = ScanArtifactLevel(bm[a_level]));
				var taskSubs  = Task.Run(() => subStats = ScanArtifactSubStats(bm[a_subStats]).Select(roll => RestoreLostOne(rarity, roll)).ToList());

				var taskName = Task.Run(() => setName = ScanArtifactSet(bm[a_name]));

				tasks.Add(taskGear);
				tasks.Add(taskMain);
				tasks.Add(taskLevel);
				tasks.Add(taskSubs);
				tasks.Add(taskName);
				if (b_equipped)
				{
					tasks.Add(Task.Run(() => equippedCharacter = ScanArtifactEquippedCharacter(bm[a_equippedCharacter])));
				}

				await Task.WhenAll(tasks.ToArray());
			}
			return new Artifact(setName, rarity, level, gearSlot, mainStat, subStats, equippedCharacter, id, _lock);
		}

		private static int GetRarity(Bitmap bm)
		{
			var averageColor = new ImageStatistics(bm);

			Color fiveStar = Color.FromArgb(255, 188, 105, 50);
			Color fourStar = Color.FromArgb(255, 161, 86, 224);
			Color threeStar = Color.FromArgb(255, 81, 127, 203);
			Color twoStar = Color.FromArgb(255, 42, 143, 114);
			Color oneStar = Color.FromArgb(255, 114, 119, 138);

			var colors = new List<Color> { Color.Black, oneStar, twoStar, threeStar, fourStar, fiveStar };

			var c = GenshinProcesor.ClosestColor(colors, averageColor);

			return colors.IndexOf(c);
		}

		public static bool IsEnhancementMaterial(Bitmap card)
		{
			RECT reference = Navigation.GetAspectRatio() == new Size(16, 9) ?
				new RECT(new Rectangle(862, 80, 327, 560)) : (RECT)new Rectangle(862, 80, 328, 640);
			Bitmap nameBitmap = card.Clone(new RECT(
				Left: 0,
				Top: 0,
				Right: card.Width,
				Bottom: (int)( 38.0 / reference.Height * card.Height )), card.PixelFormat);
			string material = ScanEnhancementMaterialName(nameBitmap);
			return !string.IsNullOrWhiteSpace(material) && GenshinProcesor.enhancementMaterials.Contains(material.ToLower());
		}

		private static string ScanEnhancementMaterialName(Bitmap bm)
		{
			GenshinProcesor.SetGamma(0.2, 0.2, 0.2, ref bm);
			Bitmap n = GenshinProcesor.ConvertToGrayscale(bm);
			GenshinProcesor.SetInvert(ref n);

			// Analyze
			string name = Regex.Replace(GenshinProcesor.AnalyzeText(n).ToLower(), @"[\W]", string.Empty);
			name = GenshinProcesor.FindClosestMaterialName(name);
			n.Dispose();

			return name;
		}

		#region Task Methods

		private static string ScanArtifactGearSlot(Bitmap bm)
		{
			// Process Img
			Bitmap n = GenshinProcesor.ConvertToGrayscale(bm);
			GenshinProcesor.SetContrast(80.0, ref n);
			GenshinProcesor.SetInvert(ref n);

			string gearSlot = GenshinProcesor.AnalyzeText(n).Trim().ToLower();
			gearSlot = Regex.Replace(gearSlot, @"[\W_]", string.Empty);
			gearSlot = GenshinProcesor.FindClosestGearSlot(gearSlot);
			n.Dispose();
			return gearSlot;
		}

		private static string ReadMainStat(Bitmap bm)
		{
			Bitmap copy = (Bitmap)bm.Clone();
			GenshinProcesor.SetContrast(100.0, ref copy);
			Bitmap n = GenshinProcesor.ConvertToGrayscale(copy);
			GenshinProcesor.SetThreshold(135, ref n);
			GenshinProcesor.SetInvert(ref n);

			// Remove anything not a-z as well as removes spaces/underscores
			string text = Regex.Replace(GenshinProcesor.AnalyzeText(n).ToLower().Trim(), @"[\W_0-9]", string.Empty);
			n.Dispose();
			copy.Dispose();
			return GenshinProcesor.FindClosestStat(text, 80);
		}

		private static string ScanArtifactMainStat(Bitmap bm, string gearSlot)
		{
			switch (gearSlot)
			{
				// Flower of Life. Flat HP
				case "flower":
					return GenshinProcesor.Stats["hp"];

				// Plume of Death. Flat ATK
				case "plume":
					return GenshinProcesor.Stats["atk"];

				// Otherwise it's either sands, goblet or circlet.
				default:
					// The wide crop fits long FR labels but picks up the artifact art next to short ones
					// ("DÉF", "PV"): retry on the left 55% when the full width matches no stat.
					string mainStat = ReadMainStat(bm);
					if (string.IsNullOrWhiteSpace(mainStat))
						using (var left = GenshinProcesor.CopyBitmap(bm, new Rectangle(0, 0, (int)(bm.Width * 0.55), bm.Height)))
							mainStat = ReadMainStat(left);

					if (mainStat == "def" || mainStat == "atk" || mainStat == "hp")
					{
						mainStat += "_";
					}
					return mainStat;
			}
		}

		private static int ScanArtifactLevel(Bitmap bm)
		{
			// Process Img
			Bitmap n = GenshinProcesor.ConvertToGrayscale(bm);
			GenshinProcesor.SetContrast(80.0, ref n);
			GenshinProcesor.SetInvert(ref n);

			// numbersOnly = true => seems to interpret the '+' as a '4'
			string text = GenshinProcesor.AnalyzeText(n, Tesseract.PageSegMode.SingleWord).Trim().ToLower();
			n.Dispose();

			// Get rid of all non digits
			text = Regex.Replace(text, @"[\D]", string.Empty);

			return int.TryParse(text, out int level) ? level : -1;
		}

		private static List<SubStat> ScanArtifactSubStats(Bitmap artifactImage)
        {
            Bitmap bm = (Bitmap)artifactImage.Clone();
            try
            {
                GenshinProcesor.SetBrightness(-30, ref bm);
                GenshinProcesor.SetContrast(85, ref bm);
                var errors = new List<string>();
                List<KeyValuePair<string, decimal>> Read(Bitmap image)
                {
                    errors.Clear();
                    string text;
                    using (var n = GenshinProcesor.ConvertToGrayscale(image))
                        text = GenshinProcesor.AnalyzeText(n, Tesseract.PageSegMode.Auto).ToLower();
                    return GameLanguage.IsFrench
                        ? FrenchRecognition.ReadArtifactSubstats(text, name => GenshinProcesor.FindClosestStat(name,80), errors.Add)
                        : EnglishRecognition.ReadArtifactSubstats(text, name => GenshinProcesor.FindClosestStat(name,80), errors.Add);
                }
                var pairs = Read(bm);
                // A "+" read as a letter ("energiet5,2 %") comes out right at twice the size.
                if (errors.Count > 0)
                    using (var larger = GenshinProcesor.ScaleImage(bm, 2)) pairs = Read(larger);
                errors.ForEach(UserInterface.AddError);
                return pairs.Select(pair => new SubStat { stat=pair.Key,value=pair.Value }).ToList();
            }
            finally { bm?.Dispose(); }
        }

        private static string ScanArtifactEquippedCharacter(Bitmap bm)
        {
            using (Bitmap image = GenshinProcesor.ConvertToGrayscale(bm))
            {
                Bitmap adjusted = image;
                GenshinProcesor.SetContrast(60.0, ref adjusted);
                string extracted = GenshinProcesor.AnalyzeText(adjusted);
                return GameLanguage.IsFrench
                    ? FrenchRecognition.ReadEquippedCharacter(extracted, name => GenshinProcesor.FindClosestCharacterName(name))
                    : EnglishRecognition.ReadEquippedCharacter(extracted, name => GenshinProcesor.FindClosestCharacterName(name));
            }
        }

		private static string ScanArtifactSet(Bitmap itemName)
        {
            GenshinProcesor.SetGamma(0.2, 0.2, 0.2, ref itemName);
            Bitmap grayscale = GenshinProcesor.ConvertToGrayscale(itemName);
            GenshinProcesor.SetInvert(ref grayscale);

            // Analyze
            using (Bitmap padded = new Bitmap((int)(grayscale.Width + grayscale.Width * .1), grayscale.Height + (int)(grayscale.Height * .5)))
            {
                using (Graphics g = Graphics.FromImage(padded))
                {
                    g.Clear(Color.White);
                    g.DrawImage(grayscale, (padded.Width - grayscale.Width) / 2, (padded.Height - grayscale.Height) / 2);

                    var scannedText = GenshinProcesor.AnalyzeText(grayscale, Tesseract.PageSegMode.Auto).ToLower().Replace("\n", " ");
                    string text = Regex.Replace(scannedText, @"[\W]", string.Empty);
                    text = GenshinProcesor.FindClosestArtifactSetFromArtifactName(text);

					grayscale.Dispose();

					return text;
                }
            }
        }

        #endregion Task Methods
    }
}
