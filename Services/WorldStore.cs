using System.Text.Json;
using System.Text.Json.Nodes;

namespace CamperVan.Services;

/// <summary>
/// Penyimpanan keadaan dunia per seed: App_Data/worlds/&lt;seed&gt;.json. Dunia dikenali dari seed-nya, jadi siapa pun yang
/// memegang seed itu (host mana pun) melanjutkan dunia yang sama. Pohon tumbang (fl) dan pohon tanam (pt) hanya bertambah (gabungan/union),
/// jadi pemain non-host pun bisa ikut menyetor tanpa menghapus perubahan orang lain. Bidang lain hanya boleh ditimpa oleh host (full).
/// </summary>
public sealed class WorldStore
{
    public const int MaxBytes = 2_000_000, MaxFelled = 30000, MaxPlanted = 6000;
    private readonly string _dir;
    private readonly object _lock = new();
    private readonly Dictionary<string, DateTime> _last = new();
    private readonly ILogger<WorldStore> _log;

    public WorldStore(IConfiguration config, ILogger<WorldStore> log)
    {
        _log = log;
        _dir = Path.Combine(DataDir.Resolve(config), "worlds");
        try { Directory.CreateDirectory(_dir); } catch { /* ditangani saat menulis */ }
    }

    private string FileFor(long seed) => Path.Combine(_dir, seed.ToString() + ".json");

    public string Get(long seed)
    {
        lock (_lock)
        {
            try { string f = FileFor(seed); return File.Exists(f) ? File.ReadAllText(f) : "{}"; }
            catch (Exception ex) { _log.LogWarning(ex, "Gagal membaca dunia {Seed}", seed); return "{}"; }
        }
    }

    /// <summary>Simpan. full = host (menimpa semua bidang); selain itu hanya menggabungkan fl & pt. Mengembalikan false bila ditolak.</summary>
    public bool Put(string user, long seed, bool full, JsonObject state, out string error)
    {
        error = "";
        string rk = user + "|" + seed;
        lock (_lock)
        {
            if (_last.TryGetValue(rk, out var t) && (DateTime.UtcNow - t).TotalSeconds < 3 && !full) return true;   // terlalu sering: abaikan diam-diam
            _last[rk] = DateTime.UtcNow;
            JsonObject cur;
            try { cur = JsonNode.Parse(Get(seed)) as JsonObject ?? new JsonObject(); } catch { cur = new JsonObject(); }

            var fl = new HashSet<string>();
            if (cur["fl"] is JsonArray a0) foreach (var n in a0) if (n is JsonValue v && v.TryGetValue<string>(out var s0)) fl.Add(s0);
            if (state["fl"] is JsonArray a1) foreach (var n in a1) if (n is JsonValue v && v.TryGetValue<string>(out var s1) && s1.Length < 40) fl.Add(s1);
            if (fl.Count > MaxFelled) { error = "Terlalu banyak data pohon"; return false; }

            var pt = new Dictionary<string, JsonNode>();
            void addPt(JsonArray arr)
            {
                foreach (var n in arr)
                {
                    if (n is not JsonArray r || r.Count != 6) continue;
                    try { string key = Math.Round(r[0]!.GetValue<double>(), 1) + "," + Math.Round(r[1]!.GetValue<double>(), 1); if (!pt.ContainsKey(key) && pt.Count < MaxPlanted) pt[key] = JsonNode.Parse(r.ToJsonString())!; } catch { }
                }
            }
            if (cur["pt"] is JsonArray p0) addPt(p0);
            if (state["pt"] is JsonArray p1) addPt(p1);

            if (full) foreach (var kv in state.ToList()) { if (kv.Key == "fl" || kv.Key == "pt") continue; state.Remove(kv.Key); cur[kv.Key] = kv.Value; }
            var flArr = new JsonArray(); foreach (var s in fl) flArr.Add(s);
            var ptArr = new JsonArray(); foreach (var v in pt.Values) ptArr.Add(v);
            cur["fl"] = flArr; cur["pt"] = ptArr; cur["ts"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

            string raw = cur.ToJsonString();
            if (raw.Length > MaxBytes) { error = "Data dunia terlalu besar"; return false; }
            try
            {
                string f = FileFor(seed), tmp = f + ".tmp";
                File.WriteAllText(tmp, raw); File.Move(tmp, f, true);
            }
            catch (Exception ex) { _log.LogError(ex, "Gagal menulis dunia {Seed}", seed); error = "Gagal menyimpan"; return false; }
            return true;
        }
    }
}
