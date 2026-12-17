using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CamperVan.Services;

public sealed class UserRecord
{
    public string Name { get; set; } = "";
    public string Salt { get; set; } = "";
    public string Hash { get; set; } = "";
    public string? Save { get; set; }
    public DateTime Created { get; set; } = DateTime.UtcNow;
    /// <summary>Saldo Rp (otoritas server). Akun lama diberi saldo awal sekali (Seeded).</summary>
    public long Money { get; set; }
    public bool Seeded { get; set; }
    /// <summary>true bila saldo awal lama (Rp 100.000, v3.41) sudah ditarik kembali.</summary>
    public bool SeedRemoved { get; set; }
    public bool Banned { get; set; }
    public DateTime? BannedAt { get; set; }
    /// <summary>Berganti tiap login sungguhan; dipakai giveaway "saat baru login" (sekali klaim per login).</summary>
    public string LoginStamp { get; set; } = "";
    public DateTime LastSeen { get; set; }
    /// <summary>idGiveaway -> kunci klaim terakhir (tanggal lokal untuk harian, LoginStamp untuk saat-login).</summary>
    public Dictionary<string, string> Claims { get; set; } = new();
}

/// <summary>Penyimpanan akun + progres game: satu file JSON per pemain di folder khusus App_Data/users/. Password di-hash PBKDF2-SHA256.</summary>
public sealed class UserStore : IDisposable
{
    private const int Iterations = 100_000;
    public const long StartMoney = 0;                     // tidak ada saldo awal
    public const long MaxMoney = 9_000_000_000_000_000;   // batas aman bilangan bulat di JavaScript (2^53 ~ 9,007e15)
    private static readonly Regex NameRx = new("^[A-Za-z0-9_]{3,16}$", RegexOptions.Compiled);

    private readonly object _lock = new();
    private readonly Dictionary<string, UserRecord> _users = new(StringComparer.OrdinalIgnoreCase);
    private readonly string _dir;
    private readonly HashSet<string> _dirtyNames = new(StringComparer.OrdinalIgnoreCase);
    private readonly ILogger<UserStore> _log;
    private readonly Timer _timer;
    private bool _dirty;

    public UserStore(IConfiguration config, ILogger<UserStore> log)
    {
        _log = log;
        string root = DataDir.Resolve(config);
        _dir = Path.Combine(root, "users");
        try { Directory.CreateDirectory(_dir); } catch { /* ditangani saat menulis */ }
        try
        {
            foreach (string f in Directory.EnumerateFiles(_dir, "*.json"))
            {
                try
                {
                    var u = JsonSerializer.Deserialize<UserRecord>(File.ReadAllText(f));
                    if (u != null && !string.IsNullOrEmpty(u.Name)) _users[u.Name] = u;
                }
                catch (Exception ex)
                {
                    _log.LogError(ex, "Gagal membaca {File}", f);
                    try { File.Copy(f, f + ".bad", true); } catch { /* abaikan */ }
                }
            }
            // migrasi dari format lama (satu file users.json)
            string legacy = Path.Combine(root, "users.json");
            if (File.Exists(legacy))
            {
                var list = JsonSerializer.Deserialize<List<UserRecord>>(File.ReadAllText(legacy));
                if (list != null)
                    foreach (var u in list)
                        if (!_users.ContainsKey(u.Name)) { _users[u.Name] = u; _dirtyNames.Add(u.Name); _dirty = true; }
                WriteLocked();
                if (!_dirty) File.Move(legacy, legacy + ".migrated", true);
            }
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Gagal memuat data pemain");
        }
        if (_dirty) WriteLocked();
        _timer = new Timer(_ => Flush(), null, TimeSpan.FromSeconds(10), TimeSpan.FromSeconds(10));
    }

    private static byte[] HashPassword(string password, byte[] salt) =>
        Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, 32);

    public (bool Ok, string? Error, UserRecord? User) Register(string? name, string? password)
    {
        if (name == null || !NameRx.IsMatch(name))
            return (false, "Nama 3-16 karakter: huruf, angka, atau _", null);
        if (string.IsNullOrEmpty(password) || password.Length < 6 || password.Length > 64)
            return (false, "Password 6-64 karakter", null);

        byte[] salt = RandomNumberGenerator.GetBytes(16);
        string hash = Convert.ToBase64String(HashPassword(password, salt));

        lock (_lock)
        {
            if (_users.ContainsKey(name)) return (false, "Nama sudah dipakai", null);
            var u = new UserRecord { Name = name, Salt = Convert.ToBase64String(salt), Hash = hash, Money = StartMoney, Seeded = true, SeedRemoved = true, LoginStamp = Guid.NewGuid().ToString("N"), LastSeen = DateTime.UtcNow };
            _users[name] = u;
            _dirty = true; _dirtyNames.Add(name);
            WriteLocked();
            return (true, null, u);
        }
    }

    public (bool Ok, string? Error, UserRecord? User) Login(string? name, string? password)
    {
        const string bad = "Nama atau password salah";
        if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(password) || password.Length > 64) return (false, bad, null);

        UserRecord? u;
        string saltB64, hashB64;
        lock (_lock)
        {
            if (!_users.TryGetValue(name, out u)) return (false, bad, null);
            if (u.Banned) return (false, "Akun ini diblokir oleh admin.", null);
            saltB64 = u.Salt;
            hashB64 = u.Hash;
        }

        try
        {
            byte[] actual = HashPassword(password, Convert.FromBase64String(saltB64));
            byte[] expected = Convert.FromBase64String(hashB64);
            if (!CryptographicOperations.FixedTimeEquals(actual, expected)) return (false, bad, null);
        }
        catch { return (false, bad, null); }

        lock (_lock) { u.LoginStamp = Guid.NewGuid().ToString("N"); u.LastSeen = DateTime.UtcNow; _dirty = true; _dirtyNames.Add(u.Name); WriteLocked(); }
        return (true, null, u);
    }

    public string? GetSave(string name)
    {
        lock (_lock) return _users.TryGetValue(name, out var u) ? u.Save : null;
    }

    public void SetSave(string name, string json)
    {
        lock (_lock)
        {
            if (!_users.TryGetValue(name, out var u)) return;
            u.Save = json;
            _dirty = true; _dirtyNames.Add(u.Name);
        }
    }

    // ------------------------------------------------------------ uang, ban, kehadiran (semua dikunci)
    public bool IsBanned(string name) { lock (_lock) return _users.TryGetValue(name, out var u) && u.Banned; }
    public bool Exists(string name) { lock (_lock) return _users.ContainsKey(name); }

    public void Touch(string name)
    {
        lock (_lock) if (_users.TryGetValue(name, out var u)) u.LastSeen = DateTime.UtcNow;   // hanya di memori (tidak menandai kotor)
    }

    public long Money(string name) { lock (_lock) return _users.TryGetValue(name, out var u) ? u.Money : 0; }

    /// <summary>Kurangi saldo bila cukup. Mengembalikan (ok, saldoSekarang).</summary>
    public (bool Ok, long Balance) TrySpend(string name, long amount)
    {
        lock (_lock)
        {
            if (amount < 0 || !_users.TryGetValue(name, out var u)) return (false, 0);
            if (u.Money < amount) return (false, u.Money);
            u.Money -= amount; Dirty(u); return (true, u.Money);
        }
    }

    public long Credit(string name, long amount)
    {
        lock (_lock)
        {
            if (amount <= 0 || !_users.TryGetValue(name, out var u)) return 0;
            u.Money = Math.Min(MaxMoney, u.Money + amount); Dirty(u); return u.Money;
        }
    }

    /// <summary>Ubah status ban. false bila akun tidak ada.</summary>
    public bool SetBan(string name, bool banned)
    {
        lock (_lock)
        {
            if (!_users.TryGetValue(name, out var u)) return false;
            u.Banned = banned; u.BannedAt = banned ? DateTime.UtcNow : null; Dirty(u); return true;
        }
    }

    public record PlayerRow(string Name, long Money, bool Banned, DateTime Created, DateTime LastSeen);
    public List<PlayerRow> Players()
    {
        lock (_lock) return _users.Values.OrderBy(u => u.Name, StringComparer.OrdinalIgnoreCase).Select(u => new PlayerRow(u.Name, u.Money, u.Banned, u.Created, u.LastSeen)).ToList();
    }

    public record GiftCtx(DateTime Created, string LoginStamp, Dictionary<string, string> Claims);
    public GiftCtx? Gift(string name)
    {
        lock (_lock) return _users.TryGetValue(name, out var u) ? new GiftCtx(u.Created, u.LoginStamp, new Dictionary<string, string>(u.Claims)) : null;
    }

    /// <summary>Klaim atomik: `next(nilaiLama)` mengembalikan nilai baru atau null (ditolak). Mengembalikan saldo baru atau null.</summary>
    public long? TryClaim(string name, string giveId, long amount, Func<string?, string?> next)
    {
        lock (_lock)
        {
            if (!_users.TryGetValue(name, out var u) || u.Banned) return null;
            u.Claims.TryGetValue(giveId, out var old);
            var nv = next(old); if (nv == null) return null;
            u.Claims[giveId] = nv; u.Money = Math.Min(MaxMoney, u.Money + amount); Dirty(u); return u.Money;
        }
    }

    public void PruneClaims(HashSet<string> alive)
    {
        lock (_lock) foreach (var u in _users.Values) { var dead = u.Claims.Keys.Where(k => !alive.Contains(k)).ToList(); if (dead.Count > 0) { foreach (var k in dead) u.Claims.Remove(k); Dirty(u); } }
    }

    private void Dirty(UserRecord u) { _dirty = true; _dirtyNames.Add(u.Name); WriteLocked(); }

    public void Flush()
    {
        lock (_lock)
        {
            if (_dirty) WriteLocked();
        }
    }

    private string FileFor(string name) => Path.Combine(_dir, name.ToLowerInvariant() + ".json");

    private void WriteLocked()
    {
        try
        {
            Directory.CreateDirectory(_dir);
            foreach (string n in _dirtyNames.ToList())
            {
                if (!_users.TryGetValue(n, out var u)) { _dirtyNames.Remove(n); continue; }
                string f = FileFor(u.Name), tmp = f + ".tmp";
                File.WriteAllText(tmp, JsonSerializer.Serialize(u));
                File.Move(tmp, f, true);
                _dirtyNames.Remove(n);
            }
            _dirty = _dirtyNames.Count > 0;
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "Gagal menulis data pemain (folder tidak bisa ditulis?)");
        }
    }

    public void Dispose()
    {
        _timer.Dispose();
        Flush();
    }
}
