using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;

namespace CamperVan.Services;

/// <summary>
/// Relay multiplayer. Server TIDAK menjalankan fisika: host (browser pemain) menjalankan van, client mengirim input lewat server.
/// Pesan (JSON teks): host/join/leave/c (client->host)/s (host->semua)/to (host->satu)/ping.
/// </summary>
public sealed class RoomHub
{
    private sealed class Client
    {
        public string Name = "";
        public WebSocket Ws = null!;
        public Room? Room;
        public bool IsHost;
        public Channel<string> Out = Channel.CreateBounded<string>(new BoundedChannelOptions(512) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });
        public CancellationTokenSource Cts = new();
    }

    private sealed class Room
    {
        public string Host = "";
        public int Seed;
        public DateTime Created = DateTime.UtcNow;
        public Client HostClient = null!;
        public Dictionary<string, Client> Members = new(StringComparer.OrdinalIgnoreCase);
    }

    private readonly object _lock = new();
    private readonly Dictionary<string, Room> _rooms = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, Client> _clients = new(StringComparer.OrdinalIgnoreCase);
    private readonly int _maxPerRoom;
    private readonly ILogger<RoomHub> _log;

    public RoomHub(IConfiguration config, ILogger<RoomHub> log)
    {
        _log = log;
        _maxPerRoom = int.TryParse(config["Game:MaxPlayersPerRoom"], out int m) && m > 0 ? m : 200;
    }

    /// <summary>Daftar host yang sedang online (untuk lobby).</summary>
    public List<object> List()
    {
        lock (_lock)
        {
            var now = DateTime.UtcNow;
            return _rooms.Values
                .OrderByDescending(r => r.Members.Count)
                .Select(r => (object)new { h = r.Host, n = r.Members.Count + 1, t = (int)(now - r.Created).TotalSeconds })
                .ToList();
        }
    }

    /// <summary>Pemain punya koneksi game (WebSocket) aktif.</summary>
    public bool IsOnline(string name) => _clients.ContainsKey(name);

    /// <summary>Putuskan koneksi pemain (dipakai saat di-ban).</summary>
    public void Kick(string name) { if (_clients.TryGetValue(name, out var c)) Drop(c); }

    public async Task RunAsync(string name, WebSocket ws, CancellationToken ct)
    {
        var c = new Client { Name = name, Ws = ws };
        if (_clients.TryGetValue(name, out var old)) { Drop(old); }          // login ganda: yang lama diputus
        _clients[name] = c;

        using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, c.Cts.Token);
        var sender = SendLoop(c, linked.Token);
        try
        {
            var buf = new byte[16 * 1024];
            var sb = new StringBuilder();
            while (ws.State == WebSocketState.Open && !linked.IsCancellationRequested)
            {
                sb.Clear();
                WebSocketReceiveResult r;
                do
                {
                    r = await ws.ReceiveAsync(new ArraySegment<byte>(buf), linked.Token);
                    if (r.MessageType == WebSocketMessageType.Close) goto done;
                    if (sb.Length + r.Count > 24 * 1024) goto done;           // pesan terlalu besar
                    sb.Append(Encoding.UTF8.GetString(buf, 0, r.Count));
                } while (!r.EndOfMessage);
                if (r.MessageType == WebSocketMessageType.Text) Handle(c, sb.ToString());
            }
        done:;
        }
        catch (OperationCanceledException) { }
        catch (WebSocketException) { }
        catch (Exception ex) { _log.LogWarning(ex, "WS error {Name}", name); }
        finally
        {
            Leave(c);
            if (_clients.TryGetValue(name, out var cur) && cur == c) _clients.TryRemove(name, out _);
            c.Out.Writer.TryComplete();
            try { await sender; } catch { }
            try { if (ws.State == WebSocketState.Open) await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "bye", CancellationToken.None); } catch { }
        }
    }

    private static async Task SendLoop(Client c, CancellationToken ct)
    {
        try
        {
            await foreach (string msg in c.Out.Reader.ReadAllAsync(ct))
            {
                if (c.Ws.State != WebSocketState.Open) break;
                await c.Ws.SendAsync(Encoding.UTF8.GetBytes(msg), WebSocketMessageType.Text, true, ct);
            }
        }
        catch { /* koneksi putus */ }
    }

    private static void Send(Client c, string json) => c.Out.Writer.TryWrite(json);
    private static string Q(string s) => JsonSerializer.Serialize(s);

    private void Drop(Client c)
    {
        try { c.Cts.Cancel(); } catch { }
        try { c.Ws.Abort(); } catch { }
    }

    private void Handle(Client c, string text)
    {
        JsonDocument doc;
        try { doc = JsonDocument.Parse(text); } catch { return; }
        using (doc)
        {
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("t", out var tp) || tp.ValueKind != JsonValueKind.String) return;
            switch (tp.GetString())
            {
                case "ping":
                    Send(c, "{\"t\":\"pong\",\"c\":" + (root.TryGetProperty("c", out var cv) ? cv.GetRawText() : "0") + "}");
                    break;

                case "host":
                {
                    int seed = root.TryGetProperty("seed", out var sv) && sv.TryGetInt32(out int s) ? s : Random.Shared.Next(1, int.MaxValue);
                    Leave(c);
                    lock (_lock)
                    {
                        var room = new Room { Host = c.Name, Seed = seed, HostClient = c };
                        _rooms[c.Name] = room;
                        c.Room = room; c.IsHost = true;
                    }
                    Send(c, "{\"t\":\"hosted\",\"room\":" + Q(c.Name) + ",\"seed\":" + seed + "}");
                    break;
                }

                case "join":
                {
                    string h = root.TryGetProperty("h", out var hv) && hv.ValueKind == JsonValueKind.String ? hv.GetString() ?? "" : "";
                    Leave(c);
                    Room? room; string? err = null; List<string> names = new();
                    lock (_lock)
                    {
                        if (!_rooms.TryGetValue(h, out room)) err = "Host tidak ditemukan (mungkin sudah keluar)";
                        else if (string.Equals(h, c.Name, StringComparison.OrdinalIgnoreCase)) err = "Tidak bisa gabung ke dunia sendiri";
                        else if (room.Members.Count + 1 >= _maxPerRoom) err = "Room penuh";
                        else
                        {
                            room.Members[c.Name] = c; c.Room = room; c.IsHost = false;
                            names.Add(room.Host); names.AddRange(room.Members.Keys);
                        }
                    }
                    if (err != null || room == null) { Send(c, "{\"t\":\"err\",\"m\":" + Q(err ?? "Gagal") + "}"); break; }
                    Send(c, "{\"t\":\"joined\",\"host\":" + Q(room.Host) + ",\"seed\":" + room.Seed + ",\"players\":" + JsonSerializer.Serialize(names) + "}");
                    Send(room.HostClient, "{\"t\":\"peer+\",\"p\":" + Q(c.Name) + "}");
                    break;
                }

                case "leave":
                    Leave(c);
                    break;

                case "c":      // client -> host
                {
                    var room = c.Room;
                    if (room == null || c.IsHost || !root.TryGetProperty("d", out var d)) break;
                    Send(room.HostClient, "{\"t\":\"c\",\"f\":" + Q(c.Name) + ",\"d\":" + d.GetRawText() + "}");
                    break;
                }

                case "s":      // host -> semua anggota
                {
                    var room = c.Room;
                    if (room == null || !c.IsHost || !root.TryGetProperty("d", out var d)) break;
                    string msg = "{\"t\":\"s\",\"d\":" + d.GetRawText() + "}";
                    Client[] members; lock (_lock) members = room.Members.Values.ToArray();
                    foreach (var m in members) Send(m, msg);
                    break;
                }

                case "to":     // host -> satu anggota
                {
                    var room = c.Room;
                    if (room == null || !c.IsHost || !root.TryGetProperty("p", out var pv) || !root.TryGetProperty("d", out var d)) break;
                    Client? m; lock (_lock) room.Members.TryGetValue(pv.GetString() ?? "", out m);
                    if (m != null) Send(m, "{\"t\":\"m\",\"d\":" + d.GetRawText() + "}");
                    break;
                }
            }
        }
    }

    private void Leave(Client c)
    {
        Room? room; Client[] members = Array.Empty<Client>(); bool wasHost;
        lock (_lock)
        {
            room = c.Room; wasHost = c.IsHost;
            if (room == null) return;
            c.Room = null; c.IsHost = false;
            if (wasHost)
            {
                _rooms.Remove(room.Host);
                members = room.Members.Values.ToArray();
                room.Members.Clear();
                foreach (var m in members) m.Room = null;
            }
            else room.Members.Remove(c.Name);
        }
        if (wasHost) foreach (var m in members) Send(m, "{\"t\":\"closed\"}");
        else Send(room.HostClient, "{\"t\":\"peer-\",\"p\":" + Q(c.Name) + "}");
    }
}
