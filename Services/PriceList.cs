using System.Text.Json;

namespace CamperVan.Services;

/// <summary>Harga barang toko (Rp) dibaca dari wwwroot/game/prices.json, sumber yang sama dengan yang ditampilkan klien. Server yang menentukan harga sebenarnya.</summary>
public sealed class PriceList
{
    private readonly Dictionary<string, long> _p = new(StringComparer.Ordinal);

    public PriceList(IWebHostEnvironment env, ILogger<PriceList> log)
    {
        try
        {
            string f = Path.Combine(env.WebRootPath ?? "wwwroot", "game", "prices.json");
            var d = JsonSerializer.Deserialize<Dictionary<string, long>>(File.ReadAllText(f));
            if (d != null) foreach (var kv in d) if (kv.Value > 0) _p[kv.Key] = kv.Value;
        }
        catch (Exception ex) { log.LogError(ex, "prices.json tidak terbaca; toko menolak semua pembelian"); }
    }

    public bool TryGet(string id, out long price) => _p.TryGetValue(id, out price);
    public int Count => _p.Count;
}
