using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CamperVan.Models;
using CamperVan.Services;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.StaticFiles;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<UserStore>();
builder.Services.AddSingleton<GiveawayStore>();
builder.Services.AddSingleton<PriceList>();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddSingleton<LoginGuard>();
builder.Services.AddSingleton<RoomHub>();
builder.Services.AddSingleton<MusicStore>();
builder.Services.AddSingleton<WorldStore>();
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o => o.MultipartBodyLengthLimit = MusicStore.MaxBytes + 4 * 1024 * 1024);
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.PropertyNameCaseInsensitive = true);

var app = builder.Build();

// Simpan data saat aplikasi berhenti/restart.
app.Lifetime.ApplicationStopping.Register(() => app.Services.GetRequiredService<UserStore>().Flush());

var contentTypes = new FileExtensionContentTypeProvider();
contentTypes.Mappings[".glb"] = "model/gltf-binary";
contentTypes.Mappings[".gltf"] = "model/gltf+json";

// WebSocket relay multiplayer. Nama tipe dikualifikasi penuh agar tidak ambigu dengan namespace lain.
app.UseWebSockets(new Microsoft.AspNetCore.Builder.WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(20) });

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypes,
    OnPrepareResponse = ctx =>
    {
        string path = ctx.Context.Request.Path.Value ?? "";
        string ext = Path.GetExtension(path).ToLowerInvariant();
        bool code = path == "/" || ext == ".html" || ext == ".js" || ext == ".css" || ext == ".json";
        // Halaman dan kode (html/js/css/json) selalu dicek ulang lewat ETag (304 bila tak berubah) supaya update langsung terpakai;
        // aset biner (ikon, model, gambar) boleh di-cache 1 jam agar tidak diunduh ulang (penting saat ping tinggi).
        ctx.Context.Response.Headers["Cache-Control"] = code ? "no-cache" : "public,max-age=3600";
    },
});

static JsonElement? ParseSave(string? s)
{
    if (string.IsNullOrEmpty(s)) return null;
    try
    {
        using var doc = JsonDocument.Parse(s);
        return doc.RootElement.Clone();
    }
    catch { return null; }
}

// Kunci admin musik (Music:AdminKey). Salah >8x dari satu IP = diblok 5 menit (LoginGuard). Mengembalikan null bila lolos.
static IResult? AdminCheck(HttpContext ctx, IConfiguration cfg, LoginGuard guard)
{
    string key = cfg["Music:AdminKey"] ?? "";
    if (key.Length < 8)
        return Results.Json(new { ok = false, error = "Kunci admin belum diatur. Isi Music:AdminKey (minimal 8 karakter) di appsettings.json." }, statusCode: 503);
    string ip = "music:" + (ctx.Connection.RemoteIpAddress?.ToString() ?? "?");
    if (guard.IsBlocked(ip)) return Results.Json(new { ok = false, error = "Terlalu banyak percobaan. Coba lagi 5 menit lagi." }, statusCode: 429);
    string given = ctx.Request.Headers["X-Admin-Key"].ToString();
    bool ok = CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(given)), SHA256.HashData(Encoding.UTF8.GetBytes(key)));
    if (!ok) { guard.Fail(ip); return Results.Json(new { ok = false, error = "Kunci admin salah." }, statusCode: 401); }
    guard.Success(ip);
    return null;
}

static string? ReadAdminPage(string res = "musik-admin.html")
{
    using var st = System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream(res);
    if (st == null) return null;
    using var rd = new StreamReader(st, Encoding.UTF8);
    return rd.ReadToEnd();
}

static string? UserFrom(HttpContext ctx, TokenService tokens)
{
    string h = ctx.Request.Headers.Authorization.ToString();
    if (!h.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return null;
    string? n = tokens.Validate(h.Substring(7).Trim());
    if (n != null) ctx.RequestServices.GetRequiredService<UserStore>().Touch(n);      // tanda "online" (lobby / simpan / dompet)
    return n;
}

app.MapPost("/api/register", (AuthRequest req, HttpContext ctx, UserStore users, TokenService tokens, LoginGuard guard) =>
{
    string ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
    if (guard.IsBlocked(ip))
        return Results.Json(new { ok = false, error = "Terlalu banyak percobaan. Coba lagi beberapa menit." }, statusCode: 429);

    var r = users.Register(req.Name, req.Password);
    if (!r.Ok || r.User == null)
        return Results.Json(new { ok = false, error = r.Error ?? "Pendaftaran gagal" }, statusCode: 400);

    return Results.Json(new { ok = true, token = tokens.Create(r.User.Name), name = r.User.Name, money = r.User.Money, save = (JsonElement?)null });
});

app.MapPost("/api/login", (AuthRequest req, HttpContext ctx, UserStore users, TokenService tokens, LoginGuard guard) =>
{
    string ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
    if (guard.IsBlocked(ip))
        return Results.Json(new { ok = false, error = "Terlalu banyak percobaan. Coba lagi beberapa menit." }, statusCode: 429);

    var r = users.Login(req.Name, req.Password);
    if (!r.Ok || r.User == null)
    {
        guard.Fail(ip);
        return Results.Json(new { ok = false, error = r.Error ?? "Login gagal" }, statusCode: 401);
    }

    guard.Success(ip);
    return Results.Json(new { ok = true, token = tokens.Create(r.User.Name), name = r.User.Name, money = r.User.Money, save = ParseSave(r.User.Save) });
});

// Validasi token + ambil progres terakhir (dipakai saat membuka ulang game tanpa login ulang).
app.MapGet("/api/me", (HttpContext ctx, UserStore users, TokenService tokens) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    return Results.Json(new { ok = true, name, money = users.Money(name), save = ParseSave(users.GetSave(name)) });
});

// Keadaan dunia per seed (pohon tumbang/tanam, apel, loot, api unggun, van, dll). Host menimpa (full), pemain lain hanya menyetor gabungan pohon.
app.MapGet("/api/world/{seed:long}", (long seed, HttpContext ctx, TokenService tokens, WorldStore worlds) =>
{
    if (UserFrom(ctx, tokens) == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    return Results.Content("{\"ok\":true,\"state\":" + worlds.Get(seed) + "}", "application/json");
});

app.MapPut("/api/world/{seed:long}", (long seed, JsonElement body, HttpContext ctx, TokenService tokens, WorldStore worlds) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    if (body.ValueKind != JsonValueKind.Object) return Results.Json(new { ok = false, error = "Data tidak valid" }, statusCode: 400);
    string raw = body.GetRawText();
    if (raw.Length > WorldStore.MaxBytes) return Results.Json(new { ok = false, error = "Data terlalu besar" }, statusCode: 413);
    System.Text.Json.Nodes.JsonObject? o;
    try { o = System.Text.Json.Nodes.JsonNode.Parse(raw) as System.Text.Json.Nodes.JsonObject; } catch { o = null; }
    if (o == null || o["state"] is not System.Text.Json.Nodes.JsonObject st) return Results.Json(new { ok = false, error = "Data tidak valid" }, statusCode: 400);
    bool full = o["full"] is System.Text.Json.Nodes.JsonValue fv && fv.TryGetValue<bool>(out var fb) && fb;
    st = (System.Text.Json.Nodes.JsonObject)System.Text.Json.Nodes.JsonNode.Parse(st.ToJsonString())!;
    return worlds.Put(name, seed, full, st, out string err) ? Results.Json(new { ok = true }) : Results.Json(new { ok = false, error = err }, statusCode: 413);
});

app.MapPut("/api/save", (JsonElement body, HttpContext ctx, UserStore users, TokenService tokens) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    if (body.ValueKind != JsonValueKind.Object) return Results.Json(new { ok = false, error = "Data tidak valid" }, statusCode: 400);

    string raw = body.GetRawText();
    if (raw.Length > 16384) return Results.Json(new { ok = false, error = "Data terlalu besar" }, statusCode: 413);

    users.SetSave(name, raw);
    return Results.Json(new { ok = true });
});

// Daftar semua aset game (dipakai layar "mengunduh resource" agar semuanya terunduh sebelum main).
app.MapGet("/api/manifest", (IWebHostEnvironment env) =>
{
    var list = new List<object>();
    string? root = env.WebRootPath;
    if (root != null && Directory.Exists(root))
    {
        foreach (string f in Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories))
        {
            string rel = Path.GetRelativePath(root, f).Replace('\\', '/');
            string ext = Path.GetExtension(rel).ToLowerInvariant();
            if (rel == "index.html" || ext == ".map" || ext == ".config") continue;
            list.Add(new { p = rel, s = new FileInfo(f).Length });
        }
    }
    return Results.Json(list);
});

// ---------------------------------------------------------------- Musik
// Pemain (login): daftar lagu + streaming (token lewat ?t= karena <audio> tidak bisa kirim header).
app.MapGet("/api/music", (HttpContext ctx, TokenService tokens, MusicStore music) =>
{
    if (UserFrom(ctx, tokens) == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    return Results.Json(music.List().Select(t => new { id = t.Id, no = t.No, name = t.Name, size = t.Size }).ToList());
});

app.MapGet("/api/music/{id}/stream", (string id, HttpContext ctx, TokenService tokens, MusicStore music) =>
{
    if (tokens.Validate(ctx.Request.Query["t"].ToString()) == null) return Results.StatusCode(401);
    string? path = music.PathOf(id, out string type);
    if (path == null || !File.Exists(path)) return Results.NotFound();
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    return Results.File(path, type, enableRangeProcessing: true);
});

// Admin: halaman tersembunyi (tanpa tautan dari mana pun; alamatnya Music:AdminPath, bawaan /musik-admin) + API yang dilindungi kunci.
string adminPath = "/" + (builder.Configuration["Music:AdminPath"] ?? "musik-admin").Trim('/');
string? adminHtml = null;
app.MapGet(adminPath, (HttpContext ctx) =>
{
    adminHtml ??= ReadAdminPage();
    if (adminHtml == null) return Results.NotFound();
    ctx.Response.Headers["Cache-Control"] = "no-store";
    ctx.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    return Results.Content(adminHtml, "text/html; charset=utf-8");
});

app.MapGet("/api/admin/music", (HttpContext ctx, IConfiguration cfg, LoginGuard guard, MusicStore music) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    return Results.Json(new
    {
        ok = true,
        max = MusicStore.MaxBytes,
        exts = MusicStore.AllowedList,
        tracks = music.List().Select(t => new { id = t.Id, no = t.No, name = t.Name, size = t.Size, added = t.Added }).ToList(),
    });
});

app.MapGet("/api/admin/music/{id}/file", (string id, HttpContext ctx, IConfiguration cfg, LoginGuard guard, MusicStore music) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    string? path = music.PathOf(id, out string type);
    if (path == null || !File.Exists(path)) return Results.NotFound();
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    return Results.File(path, type, enableRangeProcessing: true);
});

app.MapPost("/api/admin/music", async (HttpContext ctx, IConfiguration cfg, LoginGuard guard, MusicStore music) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
    if (limit != null && !limit.IsReadOnly) limit.MaxRequestBodySize = MusicStore.MaxBytes + 2 * 1024 * 1024;
    if (!ctx.Request.HasFormContentType) return Results.Json(new { ok = false, error = "Kirim sebagai multipart/form-data." }, statusCode: 400);
    IFormCollection form;
    try { form = await ctx.Request.ReadFormAsync(ctx.RequestAborted); }
    catch (Exception) { return Results.Json(new { ok = false, error = "Upload gagal atau file terlalu besar (maks " + (MusicStore.MaxBytes / 1048576) + " MB)." }, statusCode: 413); }
    var file = form.Files.GetFile("file");
    if (file == null || file.Length == 0) return Results.Json(new { ok = false, error = "Pilih file musik." }, statusCode: 400);
    string ext = MusicStore.SafeExt(file.FileName);
    string name = form["name"].ToString();
    // nama lagu otomatis = nama file tanpa ekstensi (hanya ekstensi terakhir dibuang; "Lagu v2.mp3" -> "Lagu v2")
    if (string.IsNullOrWhiteSpace(name)) { string fn = Path.GetFileName((file.FileName ?? "").Replace('\\', '/')); name = ext == ".audio" && !fn.EndsWith(".audio", StringComparison.OrdinalIgnoreCase) ? fn : Path.GetFileNameWithoutExtension(fn); }
    if (string.IsNullOrWhiteSpace(name)) name = "Lagu " + DateTime.Now.ToString("yyyyMMdd-HHmmss");
    await using var stream = file.OpenReadStream();
    int? no = int.TryParse(form["no"].ToString().Trim(), out int vn) ? vn : null;        // nomor urut pilihan sendiri (harus belum dipakai)
    int? from = int.TryParse(form["from"].ToString().Trim(), out int vf) ? vf : null;    // atau: mulai dari nomor kosong >= from
    var (track, error) = await music.AddAsync(name, ext, file.ContentType, stream, ctx.RequestAborted, no, from);
    if (track == null) return Results.Json(new { ok = false, error }, statusCode: error != null && error.StartsWith("Nomor urut") ? 409 : 400);
    return Results.Json(new { ok = true, track = new { id = track.Id, no = track.No, name = track.Name, size = track.Size, added = track.Added } });
});

app.MapPut("/api/admin/music/{id}", (string id, RenameRequest req, HttpContext ctx, IConfiguration cfg, LoginGuard guard, MusicStore music) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    var (st, err) = music.Update(id, req.Name, req.No);
    if (st != 0) return Results.Json(new { ok = false, error = err }, statusCode: st);
    return Results.Json(new { ok = true });
});

app.MapDelete("/api/admin/music/{id}", (string id, HttpContext ctx, IConfiguration cfg, LoginGuard guard, MusicStore music) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    if (!music.Delete(id)) return Results.Json(new { ok = false, error = "Lagu tidak ditemukan." }, statusCode: 404);
    return Results.Json(new { ok = true });
});

// ---------------------------------------------------------------- Dompet, toko, hadiah (pemain)
static object GiftView(Giveaway g, int left) => new { id = g.Id, amount = g.Amount, when = g.When, time = g.Time, perDay = g.PerDay, again = g.Again, left };
static List<(Giveaway G, int Left)> Claimable(GiveawayStore gs, UserStore users, string name, string d, string t)
{
    var ctx = users.Gift(name); if (ctx == null) return new();
    var now = DateTime.UtcNow; var list = new List<(Giveaway, int)>(); int off = GiveawayStore.OffsetMin(d, t, now);
    foreach (var g in gs.All())
    {
        if (!GiveawayStore.Eligible(g, name, ctx.Created, now)) continue;
        string? key = GiveawayStore.KeyNow(g, d, t, ctx.LoginStamp); if (key == null) continue;
        ctx.Claims.TryGetValue(g.Id, out var old);
        if (GiveawayStore.Next(g, old, key, now, off) != null) list.Add((g, GiveawayStore.Left(g, old, key)));
    }
    return list;
}

app.MapGet("/api/wallet", (HttpContext ctx, UserStore users, TokenService tokens, GiveawayStore gs) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    string d = ctx.Request.Query["d"].ToString(), t = ctx.Request.Query["t"].ToString();
    var gifts = GiveawayStore.ValidClientClock(d, t, DateTime.UtcNow) ? Claimable(gs, users, name, d, t).Select(x => GiftView(x.G, x.Left)).ToList() : new List<object>();
    return Results.Json(new { ok = true, money = users.Money(name), gifts });
});

app.MapPost("/api/gifts/claim", (ClaimRequest req, HttpContext ctx, UserStore users, TokenService tokens, GiveawayStore gs) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    if (!GiveawayStore.ValidClientClock(req.D, req.T, DateTime.UtcNow)) return Results.Json(new { ok = false, error = "Jam perangkat tidak valid." }, statusCode: 400);
    var g = gs.All().FirstOrDefault(x => x.Id == req.Id);
    var gc = users.Gift(name);
    if (g == null || gc == null || !GiveawayStore.Eligible(g, name, gc.Created, DateTime.UtcNow)) return Results.Json(new { ok = false, error = "Hadiah tidak tersedia." }, statusCode: 404);
    int off = GiveawayStore.OffsetMin(req.D!, req.T!, DateTime.UtcNow);
    string? key = GiveawayStore.KeyNow(g, req.D!, req.T!, gc.LoginStamp);
    if (key == null) return Results.Json(new { ok = false, error = "Belum waktunya (mulai " + g.Time + ")." }, statusCode: 409);
    long? bal = users.TryClaim(name, g.Id, g.Amount, old => GiveawayStore.Next(g, old, key, DateTime.UtcNow, off));
    if (bal == null) return Results.Json(new { ok = false, error = "Belum bisa klaim lagi (batas harian atau timer jeda belum habis)." }, statusCode: 409);
    return Results.Json(new { ok = true, amount = g.Amount, money = bal.Value });
});

app.MapPost("/api/shop/buy", (BuyRequest req, HttpContext ctx, UserStore users, TokenService tokens, PriceList prices) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    int qty = req.Qty < 1 ? 1 : req.Qty;
    if (qty > 99 || req.Id == null || !prices.TryGet(req.Id, out long price)) return Results.Json(new { ok = false, error = "Barang tidak dijual." }, statusCode: 400);
    var (ok, bal) = users.TrySpend(name, checked(price * qty));
    if (!ok) return Results.Json(new { ok = false, error = "Uang tidak cukup.", money = bal }, statusCode: 402);
    return Results.Json(new { ok = true, money = bal, paid = price * qty });
});

var unsellable = new HashSet<string> { "hp", "air_mineral", "roti_tawar", "pancing" };   // item starter kit
var sellWin = new System.Collections.Concurrent.ConcurrentDictionary<string, (DateTime T, int N)>();

app.MapPost("/api/shop/sell", (BuyRequest req, HttpContext ctx, UserStore users, TokenService tokens, PriceList prices) =>
{
    string? name = UserFrom(ctx, tokens);
    if (name == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    int qty = req.Qty < 1 ? 1 : req.Qty;
    if (qty > 99 || req.Id == null || !prices.TryGet(req.Id, out long price)) return Results.Json(new { ok = false, error = "Barang ini tidak bisa dijual." }, statusCode: 400);
    if (unsellable.Contains(req.Id)) return Results.Json(new { ok = false, error = "Item starter kit tidak bisa dijual." }, statusCode: 400);
    // pembatas kasar: maks 150 barang per menit per akun (inventori dipegang klien, jadi ini hanya meredam penyalahgunaan)
    var now = DateTime.UtcNow; var w = sellWin.AddOrUpdate(name, (now, qty), (_, o) => now - o.T > TimeSpan.FromMinutes(1) ? (now, qty) : (o.T, o.N + qty));
    if (w.N > 150) return Results.Json(new { ok = false, error = "Terlalu banyak menjual, coba sebentar lagi." }, statusCode: 429);
    long got = (long)Math.Floor(price * 0.5) * qty;
    return Results.Json(new { ok = true, money = users.Credit(name, got), got });
});

// ---------------------------------------------------------------- Panel admin (kunci sama dengan admin musik)
string panelPath = "/" + (builder.Configuration["Admin:Path"] ?? "admin").Trim('/');
string? panelHtml = null;
app.MapGet(panelPath, (HttpContext ctx) =>
{
    panelHtml ??= ReadAdminPage("panel-admin.html")?.Replace("{{MUSIK}}", adminPath);
    if (panelHtml == null) return Results.NotFound();
    ctx.Response.Headers["Cache-Control"] = "no-store";
    ctx.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    return Results.Content(panelHtml, "text/html; charset=utf-8");
});

app.MapGet("/api/admin/ping", (HttpContext ctx, IConfiguration cfg, LoginGuard guard) => AdminCheck(ctx, cfg, guard) ?? Results.Json(new { ok = true }));

app.MapGet("/api/admin/players", (HttpContext ctx, IConfiguration cfg, LoginGuard guard, UserStore users, RoomHub hub) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    var now = DateTime.UtcNow;
    var rows = users.Players().Select(p => new { name = p.Name, money = p.Money, banned = p.Banned, created = p.Created, online = !p.Banned && (hub.IsOnline(p.Name) || (now - p.LastSeen).TotalSeconds < 90) }).ToList();
    return Results.Json(new { ok = true, players = rows });
});

app.MapPost("/api/admin/players/{name}/{act}", (string name, string act, HttpContext ctx, IConfiguration cfg, LoginGuard guard, UserStore users, RoomHub hub) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    if (act != "ban" && act != "unban") return Results.Json(new { ok = false, error = "Aksi tidak dikenal." }, statusCode: 400);
    if (!users.SetBan(name, act == "ban")) return Results.Json(new { ok = false, error = "Akun tidak ditemukan." }, statusCode: 404);
    if (act == "ban") hub.Kick(name);
    return Results.Json(new { ok = true });
});

app.MapGet("/api/admin/giveaways", (HttpContext ctx, IConfiguration cfg, LoginGuard guard, GiveawayStore gs) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    return Results.Json(new { ok = true, giveaways = gs.All(), max = GiveawayStore.MaxAmount });
});

app.MapPost("/api/admin/giveaways", (Giveaway g, HttpContext ctx, IConfiguration cfg, LoginGuard guard, GiveawayStore gs) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    string? err = GiveawayStore.Validate(g); if (err != null) return Results.Json(new { ok = false, error = err }, statusCode: 400);
    return Results.Json(new { ok = true, giveaway = gs.Add(g) });
});

app.MapPut("/api/admin/giveaways/{id}", (string id, Giveaway g, HttpContext ctx, IConfiguration cfg, LoginGuard guard, GiveawayStore gs) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    string? err = GiveawayStore.Validate(g); if (err != null) return Results.Json(new { ok = false, error = err }, statusCode: 400);
    return gs.Update(id, g) ? Results.Json(new { ok = true }) : Results.Json(new { ok = false, error = "Giveaway tidak ditemukan." }, statusCode: 404);
});

app.MapDelete("/api/admin/giveaways/{id}", (string id, HttpContext ctx, IConfiguration cfg, LoginGuard guard, GiveawayStore gs, UserStore users) =>
{
    var fail = AdminCheck(ctx, cfg, guard); if (fail != null) return fail;
    if (!gs.Delete(id)) return Results.Json(new { ok = false, error = "Giveaway tidak ditemukan." }, statusCode: 404);
    users.PruneClaims(gs.Ids());
    return Results.Json(new { ok = true });
});

// Daftar host online untuk lobby.
app.MapGet("/api/rooms", (HttpContext ctx, TokenService tokens, RoomHub hub) =>
{
    if (UserFrom(ctx, tokens) == null) return Results.Json(new { ok = false, error = "Sesi habis, login ulang." }, statusCode: 401);
    return Results.Json(hub.List());
});

// Koneksi WebSocket game (token lewat query ?t=).
app.MapGet("/ws", async (HttpContext ctx, TokenService tokens, RoomHub hub) =>
{
    if (!ctx.WebSockets.IsWebSocketRequest) { ctx.Response.StatusCode = 400; return; }
    string? name = tokens.Validate(ctx.Request.Query["t"].ToString());
    if (name == null) { ctx.Response.StatusCode = 401; return; }
    using var ws = await ctx.WebSockets.AcceptWebSocketAsync();
    await hub.RunAsync(name, ws, ctx.RequestAborted);
});

app.MapGet("/health", () => Results.Json(new
{
    status = "ok",
    time = DateTime.UtcNow,
    workingSetMb = Environment.WorkingSet / (1024 * 1024),
}));

app.Run();
