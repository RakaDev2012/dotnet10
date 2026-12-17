using System.Security.Cryptography;
using System.Text;

namespace CamperVan.Services;

/// <summary>Token login stateless (HMAC-SHA256). Tetap valid setelah aplikasi restart selama secret.key sama.</summary>
public sealed class TokenService
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);
    private readonly byte[] _key;

    private readonly UserStore _users;

    public TokenService(IConfiguration config, ILogger<TokenService> log, UserStore users)
    {
        _users = users;
        string path = Path.Combine(DataDir.Resolve(config), "secret.key");
        byte[]? key = null;
        try
        {
            if (File.Exists(path)) key = Convert.FromBase64String(File.ReadAllText(path).Trim());
        }
        catch { key = null; }

        if (key == null || key.Length < 32)
        {
            key = RandomNumberGenerator.GetBytes(32);
            try { File.WriteAllText(path, Convert.ToBase64String(key)); }
            catch (Exception ex) { log.LogWarning(ex, "Tidak bisa menulis secret.key; login hilang saat restart."); }
        }
        _key = key;
    }

    public string Create(string name)
    {
        long exp = DateTimeOffset.UtcNow.Add(Lifetime).ToUnixTimeSeconds();
        string p = B64(Encoding.UTF8.GetBytes(name + "|" + exp.ToString()));
        return p + "." + B64(Sign(p));
    }

    /// <summary>Mengembalikan nama pemain bila token valid, selain itu null.</summary>
    public string? Validate(string? token)
    {
        if (string.IsNullOrEmpty(token)) return null;
        int dot = token.IndexOf('.');
        if (dot <= 0 || dot >= token.Length - 1) return null;

        string p = token.Substring(0, dot);
        byte[] sig;
        string payload;
        try
        {
            sig = FromB64(token.Substring(dot + 1));
            payload = Encoding.UTF8.GetString(FromB64(p));
        }
        catch { return null; }

        if (!CryptographicOperations.FixedTimeEquals(sig, Sign(p))) return null;

        int bar = payload.LastIndexOf('|');
        if (bar <= 0) return null;
        if (!long.TryParse(payload.Substring(bar + 1), out long exp)) return null;
        if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > exp) return null;
        string nm = payload.Substring(0, bar);
        if (!_users.Exists(nm) || _users.IsBanned(nm)) return null;      // akun dihapus / diblokir: token langsung tidak berlaku
        return nm;
    }

    private byte[] Sign(string data)
    {
        using var h = new HMACSHA256(_key);
        return h.ComputeHash(Encoding.UTF8.GetBytes(data));
    }

    private static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] FromB64(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        switch (s.Length % 4)
        {
            case 2: s += "=="; break;
            case 3: s += "="; break;
        }
        return Convert.FromBase64String(s);
    }
}
