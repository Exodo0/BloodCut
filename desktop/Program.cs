using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new EditorWindow());
    }
}

internal sealed class EditorWindow : Form
{
    readonly WebView2 view = new WebView2();
    readonly string root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", ".."));
    readonly string address;
    public EditorWindow()
    {
        string port = Environment.GetEnvironmentVariable("BLOODCUT_PORT") ?? "4317";
        address = "http://127.0.0.1:" + port + "/";
        Text = "BloodCut";
        Width = 1400; Height = 900; MinimumSize = new Size(800, 600);
        if (Environment.GetEnvironmentVariable("BLOODCUT_TEST_HIDDEN") == "1") { Opacity = 0; ShowInTaskbar = false; }
        string icon = Path.Combine(root, "assets", "bloodcut.ico");
        if (File.Exists(icon)) Icon = new Icon(icon);
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
        Shown += async delegate {
            try {
                await Task.Run((Action)EnsureServer);
                string profile = Environment.GetEnvironmentVariable("BLOODCUT_WEBVIEW_PROFILE") ??
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BloodCut", "WebView2");
                var env = await CoreWebView2Environment.CreateAsync(null, profile, null);
                await view.EnsureCoreWebView2Async(env);
                view.CoreWebView2.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e) {
                    Uri u;
                    if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out u) || u.Scheme != "http" || u.Authority != new Uri(address).Authority) e.Cancel = true;
                };
                view.CoreWebView2.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
                view.Source = new Uri(address);
            } catch (Exception e) {
                MessageBox.Show(this, e.Message, "BloodCut", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        };
    }
    bool Ready()
    {
        try {
            var request = (HttpWebRequest)WebRequest.Create(address + "api/session");
            request.Timeout = 700;
            using (var response = request.GetResponse()) return response.ContentType.StartsWith("application/json");
        } catch { return false; }
    }
    void EnsureServer()
    {
        if (Ready()) return;
        var info = new ProcessStartInfo("node", "\"" + Path.Combine(root, "server.mjs") + "\"");
        info.WorkingDirectory = root;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        Process.Start(info);
        for (int i = 0; i < 60; i++) {
            System.Threading.Thread.Sleep(200);
            if (Ready()) return;
        }
        throw new Exception("No se pudo iniciar el servicio. Ejecuta npm start para ver el error.");
    }
}
