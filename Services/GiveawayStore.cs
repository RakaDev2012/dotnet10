using System.Text.Json;
using System.Text.RegularExpressions;

namespace CamperVan.Services;

public sealed class Giveaway
{
    public string Id { get; set; } = "";
    /// <summary>all = semua orang; list = pemain pilihan; new = akun terdaftar &lt; 1 hari.</summary>
    public string Target { get; set; } = "all";
    public List<string> Users { get; set; } = new();
    public long Amount { get; set; }
    /// <summary>daily = tiap hari pada jam tertentu (zona waktu pemain); login = tiap kali login baru.</summary>
    public string When { get; set; } = "daily";
    public string Time { get; set; } = "00:00";
    public DateTime Created { get; set; } = DateTime.UtcNow;
    /// <summary>Maks berapa kali bisa diklaim dalam sehari (harian) / per login (saat login).</summary>
    public int PerDay { get; set; } = 1;
    /// <summary>Pukul HH:mm (zona waktu pemain) kapan bisa diklaim lagi setelah klaim terakhir; hanya dipakai bila PerDay &gt; 1.</summary>
    public string Again { get; set; } = "";   // timer jeda antar klaim, format "jam:menit" (mis. "2:30")
}

/// <summary>Daftar giveaway (file giveaways.json di folder data) + aturan kelayakan/klaim.</summary>
public sealed class GiveawayStore
{
    public const long MaxAmount = 1_000_000_000_000_000;      // 1 kuadriliun Rp: praktis tanpa batas, tetap aman untuk JavaScript
    private static readonly Regex DateRx = new(@"^\d{4}-\d{2}-\d{2}$", RegexOptions.Compiled), TimeRx = new(@"^([01]\d|2[0-3]):[0-5]\d$", RegexOptions.Compiled), DurRx = new(@"^\d{1,4}:[0-5]\d$", RegexOptions.Compiled);
    /// <summary>Jeda "jam:menit" -> total menit (0 bila tidak valid).</summary>
    public static int DurMin(string? a) { if (a == null || !DurRx.IsMatch(a)) return 0; var p = a.Split(':'); return int.Parse(p[0]) * 60 + int.Parse(p[1]); }
    private readonly object _lock = new();
    private readonly string _file;
    private readonly List<Giveaway> _list = new();
    private readonly ILogger<GiveawayStore> _log;

    public GiveawayStore(IConfiguration config, ILogger<GiveawayStore> log)
    {
        _log = log;
        _file = Path.Combine(DataDir.Resolve(config), "giveaways.json");
        try { if (File.Exists(_file)) _list = JsonSerializer.Deserialize<List<Giveaway>>(File.ReadAllText(_file)) ?? new(); }
        catch (Exception ex) { _log.LogError(ex, "Gagal membaca giveaways.json"); }
    }

    public List<Giveaway> All() { lock (_lock) return _list.Select(Clone).ToList(); }
    public HashSet<string> Ids() { lock (_lock) return _list.Select(g => g.Id).ToHashSet(); }
    private static Giveaway Clone(Giveaway g) => new() { Id = g.Id, Target = g.Target, Users = new List<string>(g.Users), Amount = g.Amount, When = g.When, Time = g.Time, Created = g.Created, PerDay = g.PerDay, Again = g.Again };

    /// <summary>Validasi + normalisasi masukan admin. Mengembalikan pesan galat atau null.</summary>
    public static string? Validate(Giveaway g)
    {
        g.Target = (g.Target ?? "").ToLowerInvariant(); g.When = (g.When ?? "").ToLowerInvariant();
        if (g.Target is not ("all" or "list" or "new")) return "Pilih penerima giveaway.";
        if (g.When is not ("daily" or "login")) return "Pilih kapan dibagikan.";
        if (g.Amount < 1) return "Jumlah Rp minimal 1.";
        if (g.Amount > MaxAmount) return "Jumlah terlalu besar (maks " + MaxAmount.ToString("N0") + ").";
        if (g.Target == "list")
        {
            g.Users = (g.Users ?? new()).Select(u => (u ?? "").Trim()).Where(u => u.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (g.Users.Count == 0) return "Pilih minimal satu pemain.";
        }
        else g.Users = new();
        if (g.When == "daily") { g.Time = (g.Time ?? "").Trim(); if (!TimeRx.IsMatch(g.Time)) return "Jam harus format 24 jam HH:mm (00:00-23:59)."; }
        else g.Time = "";
        if (g.PerDay < 1 || g.PerDay > 1000) return "Berapa kali klaim per hari: 1 sampai 1000.";
        if (g.PerDay == 1) g.Again = "";
        else { g.Again = (g.Again ?? "").Trim(); if (DurMin(g.Again) < 1) return "Isi berapa jam:menit lagi bisa diklaim (minimal 0:01)."; }
        return null;
    }

    public Giveaway Add(Giveaway g)
    {
        lock (_lock) { g.Id = Guid.NewGuid().ToString("N")[..10]; g.Created = DateTime.UtcNow; _list.Add(g); Save(); return Clone(g); }
    }

    public bool Update(string id, Giveaway n)
    {
        lock (_lock)
        {
            var g = _list.FirstOrDefault(x => x.Id == id); if (g == null) return false;
            g.Target = n.Target; g.Users = n.Users; g.Amount = n.Amount; g.When = n.When; g.Time = n.Time; g.PerDay = n.PerDay; g.Again = n.Again; Save(); return true;
        }
    }

    public bool Delete(string id) { lock (_lock) { int c = _list.RemoveAll(x => x.Id == id); if (c > 0) Save(); return c > 0; } }

    private void Save()
    {
        try { string tmp = _file + ".tmp"; File.WriteAllText(tmp, JsonSerializer.Serialize(_list)); File.Move(tmp, _file, true); }
        catch (Exception ex) { _log.LogWarning(ex, "Gagal menulis giveaways.json"); }
    }

    // ---------------------------------------------------------------- aturan klaim
    public static bool ValidClientClock(string? d, string? t, DateTime nowUtc)
    {
        if (d == null || t == null || !DateRx.IsMatch(d) || !TimeRx.IsMatch(t) || !DateTime.TryParse(d, out var day)) return false;
        return Math.Abs((day.Date - nowUtc.Date).TotalDays) <= 1;     // tanggal lokal pemain paling jauh 1 hari dari tanggal UTC server
    }

    /// <summary>Selisih zona waktu pemain terhadap UTC (menit, kelipatan 15) dari jam lokal yang dikirim klien.</summary>
    public static int OffsetMin(string d, string t, DateTime nowUtc)
    {
        if (!DateTime.TryParse(d + "T" + t, out var local)) return 0;
        var diff = (local - new DateTime(nowUtc.Year, nowUtc.Month, nowUtc.Day, nowUtc.Hour, nowUtc.Minute, 0)).TotalMinutes;
        return (int)Math.Max(-840, Math.Min(840, Math.Round(diff / 15) * 15));
    }

    public static bool Eligible(Giveaway g, string name, DateTime created, DateTime nowUtc) => g.Target switch
    {
        "all" => true,
        "list" => g.Users.Any(u => string.Equals(u, name, StringComparison.OrdinalIgnoreCase)),
        "new" => nowUtc - created < TimeSpan.FromDays(1),
        _ => false,
    };

    /// <summary>Kunci klaim saat ini: tanggal lokal (harian) atau LoginStamp (saat login). null bila belum bisa diklaim sekarang.</summary>
    public static string? KeyNow(Giveaway g, string d, string t, string loginStamp)
    {
        if (g.When == "login") return loginStamp;
        return string.CompareOrdinal(t, g.Time) >= 0 ? d : null;       // harian: baru bisa setelah jam yang ditentukan (jam lokal pemain)
    }

    /// <summary>Status klaim tersimpan: "kunci|jumlah|ticksUtcKlaimTerakhir". Kunci = tanggal lokal (harian) atau LoginStamp (saat login).</summary>
    private static (string Key, int Count, long Last, int Off) Parse(string? old)
    {
        if (string.IsNullOrEmpty(old)) return ("", 0, 0, 0);
        var p = old.Split('|');
        if (p.Length >= 3 && int.TryParse(p[1], out var c) && long.TryParse(p[2], out var t)) return (p[0], c, t, p.Length > 3 && int.TryParse(p[3], out var o) ? o : 0);
        return (old, 1, 0, 0);          // format lama: dianggap sudah diklaim 1x pada kunci itu
    }

    /// <summary>Nilai klaim baru bila SEKARANG boleh klaim (batas per hari + jeda), selain itu null.</summary>
    public static string? Next(Giveaway g, string? old, string key, DateTime nowUtc, int offMin)
    {
        var (k, c, last, lastOff) = Parse(old);
        if (k != key)
        {
            if (g.When == "daily" && k.Length > 0 && string.CompareOrdinal(key, k) < 0) return null;    // tanggal mundur: tolak
            c = 0; last = 0;
        }
        if (c >= g.PerDay) return null;
        if (c > 0 && g.PerDay > 1 && last > 0 && DurMin(g.Again) > 0)
            if (nowUtc.Ticks - last < TimeSpan.FromMinutes(DurMin(g.Again)).Ticks) return null;   // timer jeda belum habis
        return key + "|" + (c + 1) + "|" + nowUtc.Ticks + "|" + offMin;
    }

    /// <summary>Sisa klaim pada kunci ini (untuk tampilan).</summary>
    public static int Left(Giveaway g, string? old, string key) { var (k, c, _, _) = Parse(old); return Math.Max(0, g.PerDay - (k == key ? c : 0)); }
}
