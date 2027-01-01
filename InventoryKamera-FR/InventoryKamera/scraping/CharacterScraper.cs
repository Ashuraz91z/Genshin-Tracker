using Accord.Imaging;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;

namespace InventoryKamera
{
    public static class CharacterScraper
	{
		private static NLog.Logger Logger = NLog.LogManager.GetCurrentClassLogger();

		public static void ScanCharacters(ref List<Character> Characters)
		{
			int viewed = 0, repeats = 0;
            HashSet<string> visited = new HashSet<string>();

			UserInterface.ResetCharacterDisplay();

			while (true)
			{
				Character character;
				try { character = ScanCharacter(visited); }
				catch (Exception ex) when (!(ex is InvalidOperationException || ex is System.Threading.ThreadAbortException)) // those two stop the scan
				{
					UserInterface.AddError("Personnage ignoré après une erreur, la lecture continue : " + ex.Message + "\n" + ex.StackTrace);
					character = new Character();
				}
				bool repeat = false;
				if (!string.IsNullOrWhiteSpace(character.NameGOOD))
                {
					repeat = visited.Contains(character.NameGOOD);
					if (!repeat && repeats > 0) UserInterface.AddError("Un personnage a été pris pour un autre déjà lu, juste avant " + character.NameGOOD + " ; la lecture continue.");
					if (FrenchRecognition.RoundFinished(visited, character.NameGOOD, ref repeats))
					{
						UserInterface.Trace("Parcours des personnages terminé : retour sur " + character.NameGOOD + ".");
						break;
					}
                }
				if (repeat) Logger.Info("{0} already read", character.NameGOOD);
				else if (character.IsValid())
				{
					Characters.Add(character);
					UserInterface.IncrementCharacterCount();
					UserInterface.Trace("Personnage lu : " + character.NameGOOD + " · niveau " + character.Level + " · C" + character.Constellation + " · aptitudes " + string.Join("/", character.Talents.Values));
					Logger.Info("Scanned {0} successfully", character.NameGOOD);
				}
                else if (!string.IsNullOrWhiteSpace(character.NameGOOD))
				{
					string error = "";
					if (!character.HasValidName()) error += "Invalid character name\n";
					if (!character.HasValidLevel()) error += "Invalid level\n";
					if (!character.HasValidElement()) error += "Invalid element\n";
					if (!character.HasValidConstellation()) error += "Invalid constellation\n";
					if (!character.HasValidTalents()) error += "Invalid talents\n";
					ScanReport.Partial(character);
                    UserInterface.AddError("Personnage incomplet : " + character.NameGOOD + "\n" + error);
                    Logger.Error("Failed to scan character\n" + error + character);
				}

				Navigation.SelectNextCharacter();
				UserInterface.ResetCharacterDisplay();

				if (++viewed > GenshinProcesor.Characters.Count + 8)
				{
					UserInterface.AddError("Parcours des personnages interrompu : retour au premier personnage non confirmé.");
					break;
				}
                if (viewed > 3 && visited.Count < 1) break;
			}

			// Childe passive buff fix
			for (int i = 0; i < Characters.Count; i++)
			{
				if (Characters[i].NameGOOD.ToLower() == "tartaglia" && Characters[i].Ascension >= 4)
				{
					Logger.Info("Ascension 4+ Tartaglia found at position {0}.", i);
					if (i < 4)
					{
						for (int j = 0; j < Math.Min(4, Characters.Count); j++)
						{
							Characters[j].Talents["auto"] -= 1;
							Logger.Info("Applied Tartaglia auto attack fix to {0} at position {1}.", Characters[j].NameGOOD, j);
						}
						break;
					}
					else
					{
						Characters[i].Talents["auto"] -= 1;
						Logger.Info("Applied Tartaglia auto attack fix to self only.");
						break;
					}
				}
				else if (Characters[i].NameGOOD.ToLower() == "tartaglia") break;
            }
		}

		private static Character ScanCharacter(HashSet<string> visited)
		{
			var character = new Character();
			Navigation.SelectCharacterAttributes();
			string name = null;
			string element = null;

			// Scan the Name and element of Character. Attempt 75 times max.
			ScanNameAndElement(ref name, ref element);

			if (string.IsNullOrWhiteSpace(name))
			{
				return character; // already reported by ScanNameAndElement, or a Manekin to skip
			}

			character.NameGOOD = name;
			character.Element = element;

			if (!visited.Contains(character.NameGOOD))
			{
				bool ascended = false;
				// Scan Level and ascension
				int level = ScanLevel(ref ascended);
				if (level == -1)
				{
					UserInterface.AddError($"Niveau inconnu pour {character.NameGOOD} ; lecture partielle conservée.");
					level = -1;
					ascended = false;
				}
				character.Level = level;
				character.Ascended = ascended;

				Logger.Info("{0} Level: {1}", character.NameGOOD, character.Level);
				Logger.Info("{0} Ascended: {1}", character.NameGOOD, character.Ascended);

				// Scan Experience
				//experience = ScanExperience();
				//Navigation.SystemRandomWait(Navigation.Speed.Normal);

				// Scan Constellation
				Navigation.SelectCharacterConstellation();
				character.Constellation = ScanConstellations(character);
				if (character.Constellation < 0)
				{
					UserInterface.Trace("Personnage sans constellation, lu « " + character.NameGOOD + " » : Manekin ou Manekina passé, il n'est pas suivi.");
					return new Character();
				}
				Logger.Info("{0} Constellation: {1}", character.NameGOOD, character.Constellation);
				Navigation.SystemWait(Navigation.Speed.Normal);

				// Scan Talents
				Navigation.SelectCharacterTalents();
				character.Talents = ScanTalents(character);
				Logger.Info("{0} Talents: {1}", character.NameGOOD, "{" + string.Join(", ", character.Talents.Select(kv => kv.Key + "=" + kv.Value).ToArray()) + "}");
				Navigation.SystemWait(Navigation.Speed.Normal);

                // Apply the actual C3/C5 bonus, including normal-attack constellations.
                // The Traveler is left exactly as read (e.g. C6 with every talent at 1): no bonus is removed and nothing is checked.
                if (character.Constellation >= 3 && !character.NameGOOD.Contains("Traveler") && GenshinProcesor.Characters.TryGetValue(name.ToLower(), out var characterData))
                {
                    var order = character.NameGOOD.Contains("Traveler")
                        ? characterData["ConstellationOrder"][character.Element.ToLower()]
                        : characterData["ConstellationOrder"];
                    // A talent raised by C3/C5 shows at least 4. C6 with such a talent at 1 means no constellation was ever
                    // detected as active (the loop ran to its end), as seen on a Traveler element not unlocked yet: keep C0 (and say so, except for the Traveler).
                    if (character.Constellation == 6 && Enumerable.Range(0, 2).Any(k => { string t = (string)order[k]; return !string.IsNullOrEmpty(t) && character.Talents[t] < 4; }))
                    {
                        // The Traveler's sheet depends on the element: a not-yet-unlocked element is normally C0 with talents at 1.
                        if (!character.NameGOOD.Contains("Traveler"))
                            UserInterface.AddError("Constellation de " + character.NameGOOD + " incohérente avec ses aptitudes : C0 retenu, à vérifier en jeu.");
                        character.Constellation = 0;
                    }
                    // After the reset above the constellation can be back to C0: no bonus to remove then.
                    bool traveler = character.NameGOOD.Contains("Traveler");
                    for (int bonus = 0; character.Constellation >= 3 && bonus < (character.Constellation >= 5 ? 2 : 1); bonus++)
                    {
                        string talent = (string)order[bonus];
                        // The Traveler is never rejected for this: a raised talent shows at least 4, otherwise leave it as read.
                        if (!string.IsNullOrEmpty(talent) && character.Talents[talent] >= 1 && (!traveler || character.Talents[talent] >= 4))
                            character.Talents[talent] -= 3;
                    }
                }


				return character;
			}
			return character;
		}

		public static string ScanMainCharacterName()
		{
			var xReference = 1280.0;
			var yReference = 720.0;
			if (Navigation.GetAspectRatio() == new Size(8, 5))
			{
				yReference = 800.0;
			}

			RECT region = new RECT(
				Left:   (int)(185 / xReference * Navigation.GetWidth()),
				Top:    (int)(26  / yReference * Navigation.GetHeight()),
				Right:  (int)(460 / xReference * Navigation.GetWidth()),
				Bottom: (int)(60  / yReference * Navigation.GetHeight()));

			Bitmap nameBitmap = Navigation.CaptureRegion(region);

			//Image Operations
			GenshinProcesor.SetGamma(0.2, 0.2, 0.2, ref nameBitmap);
			GenshinProcesor.SetInvert(ref nameBitmap);
			Bitmap n = GenshinProcesor.ConvertToGrayscale(nameBitmap);

			UserInterface.SetNavigation_Image(nameBitmap);

			string text = GenshinProcesor.AnalyzeText(n).Trim();
			if (text != "")
			{
				// Only keep a-Z and 0-9
				text = Regex.Replace(text, @"[\W_]", string.Empty).ToLower();

				// Only keep text up until first space
				text = Regex.Replace(text, @"\s+\w*", string.Empty);

			}
			else
			{
				UserInterface.AddError(text);
			}
			n.Dispose();
			nameBitmap.Dispose();
			return text;
		}

		/// <summary>Text of the "element / name" banner. <paramref name="line"/> is the single-line read, kept for the log.</summary>
		internal static string ReadNameAndElement(Bitmap bm, out string line)
		{
			Bitmap n = GenshinProcesor.ConvertToGrayscale(bm);
			GenshinProcesor.SetThreshold(110, ref n);
			GenshinProcesor.SetInvert(ref n);

			n = GenshinProcesor.ResizeImage(n, n.Width * 2, n.Height * 2);
			string block = GenshinProcesor.AnalyzeText(n, Tesseract.PageSegMode.Auto).ToLower().Trim();
			line = GenshinProcesor.AnalyzeText(n, Tesseract.PageSegMode.SingleLine).ToLower().Trim();
			n.Dispose();

			// Characters with wrapped names will not have a slash
			return line.Contains("/") ? line : block;
		}

		private static Rectangle NameRegion() => new RECT(
				Left:   (int)( 85  / 1280.0 * Navigation.GetWidth() ),
				Top:    (int)( 10  / 720.0 * Navigation.GetHeight() ),
				Right:  (int)( 305 / 1280.0 * Navigation.GetWidth() ),
				Bottom: (int)( 55  / 720.0 * Navigation.GetHeight() ));

		/// <summary>True when the "element / name" banner is on screen: character screen open, no panel over it.</summary>
		internal static bool IsOpen(int attempts)
		{
			for (int i = 0; i < attempts; i++)
			{
				using (Bitmap bm = Navigation.CaptureRegion(NameRegion()))
				{
					string text = ReadNameAndElement(bm, out _);
					if (text.Contains("/") && FrenchRecognition.ReadElement(text.Split('/')[0], word => GenshinProcesor.FindElementByName(word)) != "") return true;
				}
				Navigation.SystemWait(Navigation.Speed.Fast);
			}
			return false;
		}

		private static void ScanNameAndElement(ref string name, ref string element)
		{
			int attempts = 0;
			int maxAttempts = 75;
			string unknown = null;
			int unknownReads = 0;
			Rectangle region = NameRegion();

			do
			{
				Navigation.SystemWait(Navigation.Speed.Fast);
				using (Bitmap bm = Navigation.CaptureRegion(region))
				{
					string nameAndElement = ReadNameAndElement(bm, out string line);

					if (nameAndElement.Contains("/"))
					{
						var split = nameAndElement.Split('/');

						// Search for element and character name in block

						// Long name characters might look like
						// <Element>   <First Name>
						// /           <Last Name>
						element = FrenchRecognition.ReadElement(split[0], word => GenshinProcesor.FindElementByName(word));

						if (GenshinProcesor.IsManekin(split[1]))
						{
							UserInterface.Trace("Manekin ou Manekina reconnu : personnage passé, il n'est pas suivi.");
							name = null;
							element = null;
							return;
						}

						// Find character based on string after /
						// Long name characters might search by their last name only but it'll still work.
						// Letters like "q" are often misread (Xingqiu, Keqing): after 10 failed tries accept a looser name match;
						// the element check just below still has to agree, so a wrong character cannot slip through.
						name = GenshinProcesor.FindClosestCharacterName(Regex.Replace(split[1], @"[\W]", string.Empty), attempts < 10 ? 90 : 75);

						// A name read the same way ten times but matching nobody is a custom name, not an OCR error: no need for 75 attempts.
						string read = Regex.Replace(split[1], @"[\W]", string.Empty);
						if (attempts >= 10 && read.Length > 0 && !string.IsNullOrWhiteSpace(element) && string.IsNullOrWhiteSpace(name))
						{
							unknownReads = read == unknown ? unknownReads + 1 : 1;
							unknown = read;
							if (unknownReads >= 10)
							{
								bm.Save($"./logging/characters/{bm.GetHashCode()}.png");
								UserInterface.AddError($"Nom inconnu : « {read} » ({element}). Si c'est votre Voyageur, votre Nomade, ou encore Manekin ou Manekina, écrivez ce nom dans le champ correspondant : Options > Noms personnalisés.");
								name = null;
								element = null;
								return;
							}
						}

						if (!GenshinProcesor.CharacterMatchesElement(name, element)) { name = ""; element = ""; }
                    }

					if (!string.IsNullOrWhiteSpace(name) && !string.IsNullOrWhiteSpace(element))
					{
						Logger.Debug("Scanned character name as {0} with element {1}", name, element);
                        UserInterface.SetCharacter_NameAndElement(bm, name, element);
						return;
					}
					else
                    {
                        Logger.Debug("Could not parse character name/element (Atempt {0}/{1}, OCR : « {2} »). Retrying...", attempts+1, maxAttempts, line);
                        if (attempts == 0 || attempts == 20 || attempts == maxAttempts - 1) bm.Save($"./logging/characters/{bm.GetHashCode()}.png"); // a few frames, not all 75
                    }
				}
				attempts++;
				Navigation.SystemWait(Navigation.Speed.Fast);
			} while ( attempts < maxAttempts );
			UserInterface.AddError("Nom et élément d'un personnage illisibles après " + maxAttempts + " essais.");
			name = null;
			element = null;
		}

		private static int ScanLevel(ref bool ascended)
		{
            int attempt = 0;

            var xRef = 1280.0;
			var yRef = 720.0;
			if (Navigation.GetAspectRatio() == new Size(8, 5))
			{
				yRef = 800.0;
			}

			Rectangle region =  new RECT(
				Left:   (int)( 960  / xRef * Navigation.GetWidth() ),
				Top:    (int)( 135  / yRef * Navigation.GetHeight() ),
				Right:  (int)( 1125 / xRef * Navigation.GetWidth() ),
				Bottom: (int)( 163  / yRef * Navigation.GetHeight() ));

			do
			{
				Bitmap bm = Navigation.CaptureRegion(region);

				bm = GenshinProcesor.ResizeImage(bm, bm.Width * 2, bm.Height * 2);
				Bitmap n = GenshinProcesor.ConvertToGrayscale(bm);
				GenshinProcesor.SetInvert(ref n);
				GenshinProcesor.SetContrast(30.0, ref bm);

				string text = GenshinProcesor.AnalyzeText(n).Trim();
				Logger.Debug("Scanned character level as {0}", text);

				text = Regex.Replace(text, @"(?![0-9/]).", string.Empty);
				Logger.Debug("Filtered scanned text to {0}", text);
				if (text.Contains("/"))
				{
					var values = text.Split('/');
                    if (int.TryParse(values[0], out int level) && int.TryParse(values[1], out int maxLevel))
                    {
                        maxLevel = (int)Math.Round(maxLevel / 10.0, MidpointRounding.AwayFromZero) * 10;
                        ascended = 20 <= level && level < maxLevel;
                        UserInterface.SetCharacter_Level(bm, level, maxLevel);
                        n.Dispose();
                        bm.Dispose();
                        Logger.Debug("Parsed character level as {0}", level);
                        return level;
                    }
				}
				Logger.Debug("Failed to parse character level and ascension from {0} (text), retrying", text);

				attempt++;

                n.Dispose();
                bm.Dispose();
                Navigation.SystemWait(Navigation.Speed.Fast);
			} while (attempt < 50);

			return -1;
		}

		private static int ScanExperience()
		{
			int experience = 0;

			int xOffset = 1117;
			int yOffset = 151;
			Bitmap bm = new Bitmap(90, 10);
			Graphics g = Graphics.FromImage(bm);
			int screenLocation_X = Navigation.GetPosition().Left + xOffset;
			int screenLocation_Y = Navigation.GetPosition().Top + yOffset;
			g.CopyFromScreen(screenLocation_X, screenLocation_Y, 0, 0, bm.Size);

			//Image Operations
			bm = GenshinProcesor.ResizeImage(bm, bm.Width * 6, bm.Height * 6);
			//Scraper.ConvertToGrayscale(ref bm);
			//Scraper.SetInvert(ref bm);
			GenshinProcesor.SetContrast(30.0, ref bm);

			string text = GenshinProcesor.AnalyzeText(bm);
			text = text.Trim();
			text = Regex.Replace(text, @"(?![0-9\s/]).", string.Empty);

			if (Regex.IsMatch(text, "/"))
			{
				string[] temp = text.Split('/');
				experience = Convert.ToInt32(temp[0]);
			}
			else
			{
				Debug.Print("Error: Found " + experience + " instead of experience");
				UserInterface.AddError("Found " + experience + " instead of experience");
			}

			return experience;
		}

		private static int ScanConstellations(Character character)
		{
			double yReference = 720.0;
			int constellation;

			if (Navigation.GetAspectRatio() == new Size(8, 5))
			{
				yReference = 800.0;
			}

			Rectangle constActivate =  new RECT(
				Left:   (int)( 70 / 1280.0 * Navigation.GetWidth() ),
				Top:    (int)( 665 / 720.0 * Navigation.GetHeight() ),
				Right:  (int)( 100 / 1280.0 * Navigation.GetWidth() ),
				Bottom: (int)( 695 / 720.0 * Navigation.GetHeight() ));

			for (constellation = 0; constellation < 6; constellation++)
			{
				// Select Constellation
				int yOffset = (int)( ( 180 + ( constellation * 75 ) ) / yReference * Navigation.GetHeight() );

				if (Navigation.GetAspectRatio() == new Size(8, 5))
				{
					yOffset = (int)( ( 225 + ( constellation * 75 ) ) / yReference * Navigation.GetHeight() );
				}

				Navigation.SetCursor((int)( 1130 / 1280.0 * Navigation.GetWidth() ), yOffset);
				Navigation.Click();

				var pause = constellation == 0 ? 700 : 550;
				Navigation.SystemWait(pause);

				if (CaptureUpload.KeepCaptures)
				{
					var screenshot = Navigation.CaptureWindow();
					Directory.CreateDirectory($"./logging/characters/{character.NameGOOD}");
					screenshot.Save($"./logging/characters/{character.NameGOOD}/constellation_{constellation + 1}.png");
				}

				// Grab Color
				using (Bitmap region = Navigation.CaptureRegion(constActivate))
				{
					// Check a small region next to the text "Activate"
					// for a mostly white backround
					ImageStatistics statistics = new ImageStatistics(region);
					if (statistics.Red.Mean >= 190 && statistics.Green.Mean >= 190 && statistics.Blue.Mean >= 190) 
						break;
					
				}
			}

			// A real character's panel hides the name banner. Still there after six clicks: no constellation at all (Manekin, Manekina).
			// Escape would then close the whole character screen and shift every menu that follows.
			if (constellation == 6 && IsOpen(3)) return -1;

			Navigation.KeyPress(WindowsInput.Native.VirtualKeyCode.ESCAPE);
			UserInterface.SetCharacter_Constellation(constellation);
			return constellation;
		}

		private static Dictionary<string, int> ScanTalents(Character character)
		{
			var talents = new Dictionary<string, int>
			{
				{ "auto" , -1 },
				{ "skill", -1 },
				{ "burst", -1 }
			};

			int specialOffset = 0;

			// Check if character has a movement talent like
			// Mona or Ayaka
			if (character.NameGOOD.Contains("Mona") || character.NameGOOD.Contains("Ayaka")) specialOffset = 1;

			var xRef = 1280.0;
			var yRef = 720.0;

			if (Navigation.GetAspectRatio() == new Size(8, 5)) yRef = 800.0;

			Rectangle region =  new Rectangle(
				x:		(int)((Navigation.IsNormal ? 0.0003 : 0) * Navigation.GetWidth() ),
				y:		(int)((Navigation.IsNormal ? 0.1278 : 0) * Navigation.GetHeight() ),
				width:	(int)((Navigation.IsNormal ? 0.2913 : 0) * Navigation.GetWidth() ),
				height:	(int)((Navigation.IsNormal ? 0.0711 : 0) * Navigation.GetHeight() ));

			for (int i = 0; i < 3; i++)
			{
				string talent;
				// Change y-offset for talent clicking
				int yOffset = (int)( 110 / yRef * Navigation.GetHeight() ) + ( i + ( ( i == 2 ) ? specialOffset : 0 ) ) * (int)(60 / yRef * Navigation.GetHeight() );

				Navigation.SetCursor((int)(1130 / xRef * Navigation.GetWidth()), yOffset);
				Navigation.Click();
				int pause = i == 0 ? 700 : 550;
				Navigation.SystemWait(pause);
                switch (i)
                {
					default:
						talent = "auto";
						break;
					case 1:
						talent = "skill";
						break;
					case 2:
						talent = "burst";
						break;
                }

                for (int attempt = 0; attempt < 5 && (talents[talent] < 1 || talents[talent] > 15); attempt++)
				{
					Bitmap talentLevel = Navigation.CaptureRegion(region);

					talentLevel = GenshinProcesor.ResizeImage(talentLevel, talentLevel.Width * 2, talentLevel.Height * 2);

					Bitmap n = GenshinProcesor.ConvertToGrayscale(talentLevel);
					GenshinProcesor.SetContrast(60, ref n);
					GenshinProcesor.SetInvert(ref n);

					var text = GenshinProcesor.AnalyzeText(n, Tesseract.PageSegMode.SingleBlock).Trim().Split('\n').ToList();

					if (int.TryParse(Regex.Replace(text.Last(), @"\D", string.Empty), out int level))
					{
						if (level >= 1 && level <= 15)
						{
							talents[talent] = level;
							UserInterface.SetCharacter_Talent(talentLevel, level.ToString(), i);
						}
					}

					n.Dispose();
					talentLevel.Dispose();
				}
			}

			Navigation.KeyPress(WindowsInput.Native.VirtualKeyCode.ESCAPE);
			return talents;
		}
	}
}