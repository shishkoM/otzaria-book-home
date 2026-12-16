using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class Program {
    [STAThread]
    static int Main(string[] args) {
        var output = Directory.CreateDirectory(args[1]).FullName;
        var status = 1;
        Application.EnableVisualStyles();
        using var form = new Form { Text = "Home SDK fixture", ClientSize = new Size(1000, 720) };
        using var view = new WebView2 { Dock = DockStyle.Fill };
        form.Controls.Add(view);
        form.Shown += async (_, _) => {
            try {
                var profile = Directory.CreateTempSubdirectory("home-webview-");
                var environment = await CoreWebView2Environment.CreateAsync(null, profile.FullName);
                await view.EnsureCoreWebView2Async(environment);
                var web = view.CoreWebView2;
                var result = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
                web.WebMessageReceived += (_, message) => result.TrySetResult(message.WebMessageAsJson);
                web.NavigationCompleted += (_, nav) => {
                    if (!nav.IsSuccess) result.TrySetException(new Exception(nav.WebErrorStatus.ToString()));
                };
                await web.AddScriptToExecuteOnDocumentCreatedAsync(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,"fixture.js")));
                web.Navigate(new Uri(Path.GetFullPath(args[0])).AbsoluteUri);
                var raw = await result.Task.WaitAsync(TimeSpan.FromSeconds(85));
                var fixture = JsonSerializer.Deserialize<JsonElement>(raw);
                var report = JsonSerializer.Serialize(new {
                    WebView2 = environment.BrowserVersionString, Windows = Environment.OSVersion.VersionString,
                    packageSha256 = Environment.GetEnvironmentVariable("EXPECTED"), fixture
                },new JsonSerializerOptions { WriteIndented = true });
                Console.WriteLine(report);
                File.WriteAllText(Path.Combine(output,"webview.json"),report);
                using var image = File.Create(Path.Combine(output,"webview.png"));
                await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,image);
                if (fixture.GetProperty("passed").GetBoolean()) status = 0;
            } catch (Exception ex) {
                Console.Error.WriteLine(ex);
                File.WriteAllText(Path.Combine(output,"error.txt"),ex.ToString());
            } finally { form.Close(); }
        };
        Application.Run(form);
        return status;
    }
}
