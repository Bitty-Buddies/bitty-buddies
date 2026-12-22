// Bitty Hub Installer.
// Based on Notorious Installer by Meap (MIT licence, see ../LICENSE). Same window, dialogs and flow,
// but instead of downloading a game mod it unpacks and runs the Bitty Hub setup that is built into it.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using MahApps.Metro.Controls;
using MahApps.Metro.Controls.Dialogs;

namespace BittyBuddiesInstaller
{
    public partial class MainWindow : MetroWindow
    {
        private protected static readonly string TempDir = Path.Combine(Path.GetTempPath(), "BittyBuddiesInstaller");
        private protected static readonly string SetupFile = Path.Combine(TempDir, "Bitty-Buddies-Setup.exe");
        // Where the setup puts it (just for the current Windows user). From 1.5 the app is Bitty Hub;
        // it installs over Bitty Buddies (same app, new name), which removes the old one.
        private protected static readonly string InstallDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "bitty-buddies");
        private protected static string InstalledExe =>
            File.Exists(Path.Combine(InstallDir, "Bitty Hub.exe")) ? Path.Combine(InstallDir, "Bitty Hub.exe") : Path.Combine(InstallDir, "Bitty Buddies.exe");
        private protected static bool AppRunning => Process.GetProcessesByName("Bitty Hub").Length > 0 || Process.GetProcessesByName("Bitty Buddies").Length > 0;

        private protected ProgressDialogController controller;

        public MainWindow()
        {
            InitializeComponent();
            // "--update <setup.exe>": the app downloaded an update and handed it over, so show this window while it installs.
            string[] args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, "--update");
            if (i >= 0 && i + 1 < args.Length) { Title = "Bitty Hub Updater"; Loaded += (s, e) => Update(args[i + 1]); }
            else Loaded += (s, e) => Welcome(); // Start the installer once the window is showing.
        }

        private protected async void Update(string setupPath)
        {
            try
            {
                controller = await this.ShowProgressAsync("Updating Bitty Hub...", "Getting ready...");
                controller.SetCancelable(false);
                controller.SetIndeterminate();
                await Task.Run(() =>
                {
                    if (!File.Exists(setupPath)) throw new FileNotFoundException("The downloaded update is missing.", setupPath);
                    // Wait for Bitty Hub to close (it quits as soon as it starts us).
                    controller.SetMessage("Waiting for Bitty Hub to close...");
                    for (int t = 0; t < 60 && AppRunning; t++) Thread.Sleep(500);
                    controller.SetMessage("Installing the update...");
                    using (Process setup = Process.Start(new ProcessStartInfo(setupPath, "/S --updated") { UseShellExecute = false }))
                    {
                        setup.WaitForExit();
                        if (setup.ExitCode != 0) throw new Exception("The Bitty Hub setup stopped with code " + setup.ExitCode + ".");
                    }
                    controller.SetMessage("Starting Bitty Hub..."); Thread.Sleep(600);
                });
                await controller.CloseAsync();
                if (File.Exists(InstalledExe)) Process.Start(InstalledExe);
                Environment.Exit(0);
            }
            catch (Exception ex)
            {
                if (controller != null && controller.IsOpen) await controller.CloseAsync();
                await this.ShowMessageAsync("Something went wrong", "The update couldn't be installed. Bitty Hub will try again next time it starts.\n\nIf this keeps happening, download Bitty Hub again from bitty-buddies.github.io.", MessageDialogStyle.Affirmative);
                try { File.WriteAllText(Path.Combine(Path.GetTempPath(), "Bitty-Buddies-Update-Error.log"), ex.ToString()); } catch { }
                if (File.Exists(InstalledExe)) Process.Start(InstalledExe);
                Environment.Exit(0);
            }
        }

        // Bitty Hub is for personal computers. A work or school computer is one joined to an organisation's network
        // (Windows domain) or to its Microsoft Entra ID (Azure AD). A personal PC with only a work account added
        // (Outlook, Teams) doesn't count.
        private static string WorkComputerReason()
        {
            try
            {
                string win = Environment.GetEnvironmentVariable("WINDIR") ?? @"C:\Windows";
                string exe = Path.Combine(win, "Sysnative", "dsregcmd.exe");      // the real System32 from a 32-bit process
                if (!File.Exists(exe)) exe = Path.Combine(win, "System32", "dsregcmd.exe");
                if (File.Exists(exe))
                {
                    var psi = new ProcessStartInfo(exe, "/status") { UseShellExecute = false, RedirectStandardOutput = true, CreateNoWindow = true };
                    using (Process p = Process.Start(psi))
                    {
                        string output = p.StandardOutput.ReadToEnd();
                        p.WaitForExit(8000);
                        Func<string, bool> yes = name => System.Text.RegularExpressions.Regex.IsMatch(output, @"^\s*" + name + @"\s*:\s*YES\s*$", System.Text.RegularExpressions.RegexOptions.Multiline | System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                        if (yes("DomainJoined")) return "joined to an organisation's network";
                        if (yes("AzureAdJoined") || yes("EnterpriseJoined")) return "joined to an organisation's Microsoft Entra ID";
                        if (p.ExitCode == 0) return null;
                    }
                }
            }
            catch { }
            return string.IsNullOrEmpty(Environment.GetEnvironmentVariable("USERDNSDOMAIN")) ? null : "signed in to an organisation's network";
        }

        private protected async void Welcome()
        {
            string work = WorkComputerReason();
            if (work != null)
            {
                await this.ShowMessageAsync("This is a work or school computer",
                    "Bitty Hub can't be installed here. This computer is " + work + ", so it belongs to a company, school or other organisation, and Bitty Hub is only for personal computers.\n\n" +
                    "Please don't try to install it on a work or school computer: organisations often monitor what's installed, so it may be picked up by their IT team and could break their rules.",
                    MessageDialogStyle.Affirmative);
                Environment.Exit(3);
                return;
            }
            var YesNo = new MetroDialogSettings() { AffirmativeButtonText = "Install", NegativeButtonText = "Cancel" };
            string again = File.Exists(InstalledExe) ? "\n\nBitty Hub (or Bitty Buddies) is already installed. Installing again updates it and keeps your buddies, Buddy Bucks and packs." : "";
            MessageDialogResult Result = await this.ShowMessageAsync("Welcome",
                "This will install Bitty Hub, the home of Bitty Buddies (the little pixel pets that live on your desktop).\nIt installs just for your Windows account. No admin rights needed.\n\nOnly install it on your own computer. Please don't install it on a work or school computer: organisations often monitor what's installed, so it may be picked up by their IT team.\n\nFair play: if we detect cheating, a modified app or anything else against our rules (bitty-buddies.github.io/terms.html), we will ban this computer's hardware ID and terminate your account." + again,
                MessageDialogStyle.AffirmativeAndNegative, YesNo);
            if (Result == MessageDialogResult.Affirmative) Install();
            else { await this.ShowMessageAsync("Goodbye!", "The installer will now close.", MessageDialogStyle.Affirmative); Environment.Exit(0); }
        }

        private protected async void Install()
        {
            try
            {
                controller = await this.ShowProgressAsync("Installing, please wait...", "Getting ready...");
                controller.SetCancelable(false);
                controller.SetIndeterminate();

                await Task.Run(() => HeavyWorkload()); // Runs the heavy installer work so the window doesn't freeze.

                await controller.CloseAsync();

                var YesNo = new MetroDialogSettings() { AffirmativeButtonText = "Yes", NegativeButtonText = "No" };
                MessageDialogResult Result = await this.ShowMessageAsync("All done!",
                    "Bitty Hub has been installed.\nYou'll find it in your Start menu.\n\nWould you like to open Bitty Hub now?",
                    MessageDialogStyle.AffirmativeAndNegative, YesNo);
                if (Result == MessageDialogResult.Affirmative && File.Exists(InstalledExe)) Process.Start(InstalledExe);
                Environment.Exit(0);
            }
            catch (Exception ex) // Something went wrong while installing.
            {
                if (controller != null && controller.IsOpen) await controller.CloseAsync();
                await this.ShowMessageAsync("Something went wrong", "Something went wrong while installing.", MessageDialogStyle.Affirmative);

                var YesNo = new MetroDialogSettings() { AffirmativeButtonText = "Yes", NegativeButtonText = "No" };
                MessageDialogResult Result = await this.ShowMessageAsync("Report issue?",
                    "Do you want to save a log file?\n\nYou can send it to us in the Bitty Buddies Discord (discord.gg/aCHyjABJG7) so we can fix the problem.",
                    MessageDialogStyle.AffirmativeAndNegative, YesNo);
                if (Result == MessageDialogResult.Affirmative)
                {
                    string log = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Desktop), "Bitty-Buddies-Installer-Error.log");
                    File.WriteAllText(log, "Error during the Bitty Hub installation.\n\n" + ex);
                    await this.ShowMessageAsync("Error log created", "'Bitty-Buddies-Installer-Error.log' is on your desktop.\nPlease send it to us in the Bitty Buddies Discord.", MessageDialogStyle.Affirmative);
                }
                Environment.Exit(0);
            }
        }

        private protected void HeavyWorkload()
        {
            // Unpack the Bitty Hub setup that is built into this installer.
            controller.SetMessage("Unpacking Bitty Hub..."); Thread.Sleep(500);
            Directory.CreateDirectory(TempDir);
            using (Stream payload = Assembly.GetExecutingAssembly().GetManifestResourceStream("Setup.exe"))
            {
                if (payload == null) throw new InvalidOperationException("This installer is missing the Bitty Hub setup. Download it again from bitty-buddies.github.io.");
                using (FileStream file = File.Create(SetupFile))
                {
                    byte[] buffer = new byte[81920];
                    long total = payload.Length, done = 0;
                    int read;
                    while ((read = payload.Read(buffer, 0, buffer.Length)) > 0)
                    {
                        file.Write(buffer, 0, read);
                        done += read;
                        controller.SetProgress(Math.Min(1.0, (double)done / total));
                        controller.SetMessage("Unpacking Bitty Hub: " + Math.Round(100.0 * done / total) + "%");
                    }
                }
            }

            // Run the setup quietly. If Bitty Hub is open, its setup closes it first.
            controller.SetIndeterminate();
            controller.SetMessage("Installing Bitty Hub..."); Thread.Sleep(500);
            using (Process setup = Process.Start(new ProcessStartInfo(SetupFile, "/S") { UseShellExecute = false }))
            {
                setup.WaitForExit();
                if (setup.ExitCode != 0) throw new Exception("The Bitty Hub setup stopped with code " + setup.ExitCode + ".");
            }

            // Cleanup, so we don't leave any unnecessary files behind.
            controller.SetMessage("Cleaning up..."); Thread.Sleep(500);
            try { Directory.Delete(TempDir, true); } catch { /* Windows can hold the file for a moment; it's only a temp copy */ }
        }
    }
}
