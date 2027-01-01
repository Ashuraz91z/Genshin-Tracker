using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace InventoryKamera
{
    /// <summary>Opened when a user's report (ZIP or folder) is dropped on the program: asks for the names hidden in the report, then replays it.</summary>
    [System.ComponentModel.DesignerCategory("Code")]
    internal sealed class ReplayForm : Form
    {
        internal ReplayForm(string source)
        {
            var names = Replay.Names(source);
            Text = "Kamera FR · Relecture d’un rapport";
            Font = new Font("Segoe UI", 10);
            AutoSize = true; AutoSizeMode = AutoSizeMode.GrowAndShrink; Padding = new Padding(16);
            FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
            var layout = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Dock = DockStyle.Fill };
            Controls.Add(layout);

            Control Row(string label, Control field)
            {
                layout.Controls.Add(new Label { Text = label, AutoSize = true, Anchor = AnchorStyles.Left });
                field.Width = 260;
                layout.Controls.Add(field);
                return field;
            }
            void Wide(Control control) { layout.Controls.Add(control); layout.SetColumnSpan(control, 2); }

            Wide(new Label { Text = Path.GetFileName(source.TrimEnd('\\', '/')) + "\nLe pseudo est masqué dans les rapports : notez-le ici si vous le connaissez.", AutoSize = true, MaximumSize = new Size(460, 0) });
            var traveler = Row("Nom du Voyageur", new TextBox { Text = names.Traveler });
            var wanderer = Row("Nom du Nomade", new TextBox { Text = names.Wanderer });
            var manekin = Row("Nom de Manekin ou Manekina", new TextBox { Text = names.Manekin });
            var language = (ComboBox)Row("Langue du jeu", new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList });
            language.Items.AddRange(new object[] { "Français", "Anglais" });
            language.SelectedIndex = names.Language == GameLanguage.English ? 1 : 0;
            var start = new Button { Text = "Relire les captures", AutoSize = true };
            var status = new Label { AutoSize = true, MaximumSize = new Size(460, 0) };
            Wide(start); Wide(status);
            AcceptButton = start;

            start.Click += async (sender, e) =>
            {
                start.Enabled = false;
                IProgress<string> progress = new Progress<string>(text => status.Text = text);
                var chosen = new ReplayNames { Traveler = traveler.Text.Trim(), Wanderer = wanderer.Text.Trim(), Manekin = manekin.Text.Trim(),
                    Language = language.SelectedIndex == 1 ? GameLanguage.English : GameLanguage.French };
                try
                {
                    progress.Report("Préparation…");
                    string page = await Task.Run(() => Replay.Run(source, chosen, progress.Report));
                    progress.Report("Terminé : " + Path.GetDirectoryName(page));
                    Process.Start(page);
                }
                catch (Exception error)
                {
                    NLog.LogManager.GetCurrentClassLogger().Error(error, "Relecture impossible");
                    MessageBox.Show(this, "La relecture s’est arrêtée.\n\n" + error.GetBaseException().Message, "Kamera FR", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
                start.Enabled = true;
            };
        }
    }
}
