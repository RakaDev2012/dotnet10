using System.Collections.Concurrent;

namespace CamperVan.Services;

/// <summary>Pembatas sederhana percobaan login per IP (8 gagal = diblok 5 menit).</summary>
public sealed class LoginGuard
{
    private readonly ConcurrentDictionary<string, (int Fails, DateTime Until)> _map = new();

    public bool IsBlocked(string ip) => _map.TryGetValue(ip, out var e) && e.Until > DateTime.UtcNow;

    public void Fail(string ip)
    {
        _map.AddOrUpdate(
            ip,
            _ => (1, DateTime.MinValue),
            (_, e) =>
            {
                int f = e.Fails + 1;
                return f >= 8 ? (0, DateTime.UtcNow.AddMinutes(5)) : (f, e.Until);
            });
    }

    public void Success(string ip) => _map.TryRemove(ip, out _);
}
