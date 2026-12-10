using Microsoft.Web.WebView2.WinForms;

namespace MrPersonal;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }
}

internal sealed class MainForm : Form
{
    private readonly WebView2 browser = new() { Dock = DockStyle.Fill };

    public MainForm()
    {
        Text = "Mr-Personal";
        Width = 1280;
        Height = 800;
        MinimumSize = new Size(800, 600);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(browser);
        Shown += async (_, _) =>
        {
            try
            {
                await browser.EnsureCoreWebView2Async();
                browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
                browser.CoreWebView2.Settings.IsStatusBarEnabled = false;
                browser.CoreWebView2.Navigate("https://mrpersonal.marcioleandro-20.workers.dev/");
            }
            catch (Exception ex)
            {
                MessageBox.Show("Não foi possível abrir o Mr-Personal. Verifique sua conexão com a internet.\n\n" + ex.Message,
                    "Mr-Personal", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        };
    }
}
