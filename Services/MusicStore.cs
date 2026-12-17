using System.Text.Json;

namespace CamperVan.Services;

/// <summary>Satu lagu di server. Nama bisa diganti; file di disk bernama &lt;Id&gt;&lt;ekstensi&gt;.</summary>
public sealed class MusicTrack
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string File { get; set; } = "";
    public long Size { get; set; }
    public DateTime Added { get; set; }
    /// <summary>Content-type untuk streaming (dari ekstensi / tipe file saat upload).</summary>
    public string Type { get; set; } = "";
    /// <summary>Nomor urut (unik, mulai 1). Dipakai sebagai urutan & nomor di dalam game.</summary>
    public int No { get; set; }
}

/// <summary>Penyimpanan musik: App_Data/music/&lt;id&gt;.mp3 dst + index.json (id, nama, ukuran). Aman dipanggil dari banyak thread.</summary>
public sealed class MusicStore
{
    public const long MaxBytes = 200L * 1024 * 1024;   // per file
    public const int MaxTracks = 3000;
    public const int MaxName = 80;
    public const int MaxNo = 99999;

    // Ekstensi audio yang dikenal -> content-type. Ekstensi lain tetap diterima bila browser melaporkan tipe audio/* atau video/*.
    private static readonly Dictionary<string, string> Types = new(StringComparer.OrdinalIgnoreCase)
    {
        [".mp3"] = "audio/mpeg", [".mpga"] = "audio/mpeg", [".m4a"] = "audio/mp4", [".m4b"] = "audio/mp4", [".mp4"] = "audio/mp4", [".aac"] = "audio/aac",
        [".ogg"] = "audio/ogg", [".oga"] = "audio/ogg", [".opus"] = "audio/ogg", [".spx"] = "audio/ogg", [".wav"] = "audio/wav", [".wave"] = "audio/wav",
        [".flac"] = "audio/flac", [".weba"] = "audio/webm", [".webm"] = "audio/webm", [".mka"] = "audio/x-matroska", [".mkv"] = "audio/x-matroska",
        [".wma"] = "audio/x-ms-wma", [".aif"] = "audio/aiff", [".aiff"] = "audio/aiff", [".aifc"] = "audio/aiff", [".amr"] = "audio/amr", [".awb"] = "audio/amr-wb",
        [".3gp"] = "audio/3gpp", [".3ga"] = "audio/3gpp", [".3g2"] = "audio/3gpp2", [".caf"] = "audio/x-caf", [".ac3"] = "audio/ac3", [".ec3"] = "audio/eac3",
        [".mid"] = "audio/midi", [".midi"] = "audio/midi", [".ape"] = "audio/x-ape", [".wv"] = "audio/x-wavpack", [".dsf"] = "audio/x-dsf", [".au"] = "audio/basic",
        [".snd"] = "audio/basic", [".mp2"] = "audio/mpeg", [".mpc"] = "audio/x-musepack", [".tta"] = "audio/x-tta", [".ra"] = "audio/x-realaudio",
    };

    /// <summary>Tentukan content-type audio; null bila file ini bukan audio.</summary>
    public static string? ResolveType(string ext, string? clientType)
    {
        if (Types.TryGetValue(ext, out string? ct)) return ct;
        clientType = (clientType ?? "").Trim().ToLowerInvariant();
        if (clientType.StartsWith("audio/") || clientType.StartsWith("video/") || clientType == "application/ogg") return clientType.Length <= 60 && clientType.All(c => char.IsLetterOrDigit(c) || "/.+-_".Contains(c)) ? clientType : null;
        return null;
    }

    /// <summary>Ekstensi aman (huruf/angka, maks 8) atau ".audio" bila kosong/aneh.</summary>
    public static string SafeExt(string? fileName)
    {
        string e = Path.GetExtension(fileName ?? "").ToLowerInvariant();
        return e.Length >= 2 && e.Length <= 9 && e.Skip(1).All(c => c < 128 && char.IsLetterOrDigit(c)) ? e : ".audio";
    }

    private readonly string _dir;
    private readonly string _index;
    private readonly object _lock = new();
    private readonly List<MusicTrack> _tracks = new();
    private readonly ILogger<MusicStore> _log;

    public MusicStore(IConfiguration config, ILogger<MusicStore> log)
    {
        _log = log;
        _dir = Path.Combine(DataDir.Resolve(config), "music");
        _index = Path.Combine(_dir, "index.json");
        try { Directory.CreateDirectory(_dir); } catch (Exception ex) { _log.LogWarning(ex, "Folder musik tidak bisa dibuat."); }
        try
        {
            if (File.Exists(_index))
            {
                var list = JsonSerializer.Deserialize<List<MusicTrack>>(File.ReadAllText(_index));
                if (list != null) foreach (var t in list) if (!string.IsNullOrEmpty(t.Id) && File.Exists(Path.Combine(_dir, t.File))) _tracks.Add(t);
            }
        }
        catch (Exception ex) { _log.LogWarning(ex, "index.json musik tidak terbaca; daftar dimulai kosong."); }
        lock (_lock) { if (FixNumbersLocked()) SaveLocked(); }
    }

    /// <summary>Pastikan tiap lagu punya nomor urut unik (lagu lama tanpa nomor diberi nomor menurut urutan nama). True bila ada yang diubah.</summary>
    private bool FixNumbersLocked()
    {
        bool changed = false; var used = new HashSet<int>();
        foreach (var t in _tracks.Where(x => x.No > 0 && x.No <= MaxNo).OrderBy(x => x.No).ThenBy(x => x.Added)) { if (!used.Add(t.No)) t.No = 0; }
        foreach (var t in _tracks.Where(x => x.No <= 0 || x.No > MaxNo).OrderBy(x => x.Added).ThenBy(x => x.Name, StringComparer.OrdinalIgnoreCase))
        { int n = 1; while (used.Contains(n)) n++; t.No = n; used.Add(n); changed = true; }
        return changed;
    }

    /// <summary>Nomor kosong terkecil &gt;= from.</summary>
    private int NextFreeLocked(int from)
    {
        var used = _tracks.Select(x => x.No).ToHashSet(); int n = Math.Max(1, from);
        while (used.Contains(n)) n++;
        return n;
    }

    public static string AllowedList => "semua format audio (mp3, m4a, aac, ogg, opus, wav, flac, wma, aiff, amr, dll.)";

    public static string CleanName(string? s)
    {
        if (s == null) return "";
        var chars = s.Where(c => !char.IsControl(c)).ToArray();
        string t = new string(chars).Trim();
        return t.Length > MaxName ? t.Substring(0, MaxName).Trim() : t;
    }

    public List<MusicTrack> List()
    {
        lock (_lock)
        {
            return _tracks.OrderBy(t => t.No).ThenBy(t => t.Name, StringComparer.OrdinalIgnoreCase)
                .Select(t => new MusicTrack { Id = t.Id, Name = t.Name, File = t.File, Size = t.Size, Added = t.Added, No = t.No }).ToList();
        }
    }

    /// <summary>Path file + content-type untuk streaming, atau null bila id tidak ada.</summary>
    public string? PathOf(string id, out string contentType)
    {
        contentType = "application/octet-stream";
        lock (_lock)
        {
            var t = _tracks.FirstOrDefault(x => x.Id == id);
            if (t == null) return null;
            Types.TryGetValue(Path.GetExtension(t.File), out string? ct);
            contentType = !string.IsNullOrEmpty(t.Type) ? t.Type : (ct ?? "audio/mpeg");
            return Path.Combine(_dir, t.File);
        }
    }

    /// <summary>Simpan lagu baru. Mengembalikan (lagu, null) bila berhasil, atau (null, pesan galat).</summary>
    /// <param name="no">Nomor urut yang diminta (harus belum dipakai), atau null.</param>
    /// <param name="from">Bila no kosong: pakai nomor kosong terkecil &gt;= from (bawaan 1).</param>
    public async Task<(MusicTrack? Track, string? Error)> AddAsync(string name, string ext, string? clientType, Stream data, CancellationToken ct, int? no = null, int? from = null)
    {
        ext = (ext ?? "").ToLowerInvariant();
        string? type = ResolveType(ext, clientType);
        if (type == null) return (null, "Bukan file audio.");
        name = CleanName(name);
        if (name.Length == 0) return (null, "Nama lagu tidak boleh kosong.");
        if (no is < 1 or > MaxNo) { if (no != null) return (null, "Nomor urut harus 1-" + MaxNo + "."); }
        lock (_lock)
        {
            if (_tracks.Count >= MaxTracks) return (null, "Daftar penuh (maks " + MaxTracks + " lagu).");
            if (no != null && _tracks.Any(x => x.No == no)) return (null, "Nomor urut " + no + " sudah dipakai. Pilih nomor lain (kosong berikutnya: " + NextFreeLocked(no.Value) + ").");
        }

        string id = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(6)).ToLowerInvariant();
        string file = id + ext, final = Path.Combine(_dir, file), part = final + ".part";
        long size = 0;
        try
        {
            await using (var fs = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true))
            {
                var buf = new byte[81920];
                int n;
                while ((n = await data.ReadAsync(buf.AsMemory(0, buf.Length), ct)) > 0)
                {
                    size += n;
                    if (size > MaxBytes) { fs.Close(); TryDelete(part); return (null, "File terlalu besar (maks " + (MaxBytes / 1048576) + " MB)."); }
                    await fs.WriteAsync(buf.AsMemory(0, n), ct);
                }
            }
            if (size == 0) { TryDelete(part); return (null, "File kosong."); }
            File.Move(part, final, true);
        }
        catch (Exception ex)
        {
            TryDelete(part);
            _log.LogWarning(ex, "Gagal menyimpan lagu.");
            return (null, "Gagal menyimpan file di server.");
        }

        MusicTrack t;
        lock (_lock)
        {
            if (no != null && _tracks.Any(x => x.No == no)) { TryDelete(final); return (null, "Nomor urut " + no + " sudah dipakai."); }   // keduluan unggahan lain
            t = new MusicTrack { Id = id, Name = name, File = file, Size = size, Added = DateTime.UtcNow, Type = type, No = no ?? NextFreeLocked(from ?? 1) };
            _tracks.Add(t); SaveLocked();
        }
        return (t, null);
    }

    /// <summary>Ubah nama dan/atau nomor urut. Nomor harus belum dipakai lagu lain. Mengembalikan (status, pesan): 0 ok, 404 tak ada, 400/409 galat.</summary>
    public (int Status, string? Error) Update(string id, string? name, int? no)
    {
        name = CleanName(name);
        lock (_lock)
        {
            var t = _tracks.FirstOrDefault(x => x.Id == id);
            if (t == null) return (404, "Lagu tidak ditemukan.");
            if (name.Length == 0) return (400, "Nama lagu tidak boleh kosong.");
            if (no != null)
            {
                if (no < 1 || no > MaxNo) return (400, "Nomor urut harus 1-" + MaxNo + ".");
                if (_tracks.Any(x => x.No == no && x.Id != id)) return (409, "Nomor urut " + no + " sudah dipakai lagu lain (kosong berikutnya: " + NextFreeLocked(no.Value) + ").");
                t.No = no.Value;
            }
            t.Name = name; SaveLocked();
            return (0, null);
        }
    }

    public bool Delete(string id)
    {
        lock (_lock)
        {
            var t = _tracks.FirstOrDefault(x => x.Id == id);
            if (t == null) return false;
            _tracks.Remove(t); SaveLocked();
            TryDelete(Path.Combine(_dir, t.File));
            return true;
        }
    }

    private void SaveLocked()
    {
        try
        {
            string tmp = _index + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(_tracks));
            File.Move(tmp, _index, true);
        }
        catch (Exception ex) { _log.LogWarning(ex, "index.json musik gagal ditulis."); }
    }

    private static void TryDelete(string path) { try { File.Delete(path); } catch { /* abaikan */ } }
}
