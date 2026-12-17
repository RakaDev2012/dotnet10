namespace CamperVan.Services;

/// <summary>Folder khusus data semua pemain: App_Data/users/<nama>.json (satu file per pemain) + secret.key. Bisa dipindah lewat Data:Dir.</summary>
public static class DataDir
{
    public static string Resolve(IConfiguration config)
    {
        string? dir = config["Data:Dir"];
        if (string.IsNullOrWhiteSpace(dir)) dir = Path.Combine(AppContext.BaseDirectory, "App_Data");
        try { Directory.CreateDirectory(dir); } catch { /* ditangani pemanggil lewat try/catch saat menulis */ }
        return dir;
    }
}
