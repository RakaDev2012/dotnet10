# Flexible .NET 10 Docker image

Image ini membangun project .NET 10 dengan **SDK `10.0`** lalu menjalankannya pada **ASP.NET Core Runtime `10.0`** resmi Microsoft. Base ASP.NET runtime juga mencakup .NET runtime sehingga satu image dapat menjalankan aplikasi framework-dependent .NET 10 untuk **ASP.NET Core web/API, worker service, dan console app** di Linux. Tag `10.0` mengikuti patch servicing terbaru dari Microsoft Container Registry.

Image akhir menggunakan .NET 10 ASP.NET Core Runtime dan menaruh seluruh hasil publish di **`/app/wwwroot`**, yang juga menjadi working directory container. Fallback command image adalah `dotnet ./CamperVan.dll`, tetapi tidak dikunci dengan `ENTRYPOINT`; Altare Start command dapat menggantinya, misalnya menjadi `dotnet ./NamaAplikasi.dll`. ASP.NET Core dikonfigurasi mendengarkan port **80**. Worker/console tanpa HTTP tidak memerlukan port.

Untuk mencegah error batas `inotify` di host/container, image menonaktifkan reload otomatis file konfigurasi (`DOTNET_HOSTBUILDER__RELOADCONFIGONCHANGE=false`) dan mengaktifkan polling untuk watcher `PhysicalFileProvider` (`DOTNET_USE_POLLING_FILE_WATCHER=1`). Aplikasi tetap membaca konfigurasi saat startup; perubahan konfigurasi berbasis file memerlukan restart container.

> `wwwroot` pada image ini (`/app/wwwroot`) adalah direktori aplikasi hasil publish: DLL utama, file `.deps.json`, `.runtimeconfig.json`, serta file aplikasi lainnya berada di sana. Untuk project web, folder konten statis sumber bernama `wwwroot` ikut dipaketkan sebagai subfolder `/app/wwwroot/wwwroot`.

Port 80 berada di bawah 1024, jadi image menjalankan proses sebagai root agar dapat bind ke port tersebut. Untuk aplikasi web, WebSocket dapat berbagi port HTTP 80 melalui HTTP Upgrade—tidak perlu port kedua—tetapi project aplikasi tetap harus mengimplementasikan endpoint WebSocket atau SignalR. Environment variable port hanya mengatur binding Kestrel; tidak membuat endpoint WebSocket secara otomatis.

Starter endpoint `/api` menerima **GET, POST, PUT, PATCH, DELETE, HEAD, dan OPTIONS**. `OPTIONS` mengembalikan status 204 dengan header `Allow`; `HEAD` mengembalikan header/status tanpa body. Ini hanya contoh route starter: project aplikasi Anda harus memetakan method yang dibutuhkan pada route-nya sendiri. Jika request berasal dari origin browser yang berbeda, konfigurasi CORS juga diperlukan—membuka method saja tidak otomatis mengizinkan CORS preflight.

## Build project yang dipilih

Secara default Dockerfile mencari tepat satu `.csproj` di repo. Bila hanya ada satu project, project tersebut otomatis dipublish. Bila repo memiliki beberapa `.csproj`, tentukan project yang akan dibangun pada GitHub:

**Settings → Secrets and variables → Actions → Variables → New repository variable**

- Name: `APP_PROJECT`
- Value: path relatif ke project, misalnya `src/CamperVan.csproj`

Workflow meneruskan nilai itu sebagai build argument. Pastikan project menargetkan `net10.0` dan berjalan di Linux. Jangan menyimpan kredensial di project atau image.

## Start command di Altare

Di **Settings → Image → Start command**, masukkan command lengkap, misalnya:

```sh
dotnet ./CamperVan.dll
```

Untuk aplikasi lain, ganti dengan nama assembly dari hasil publish, misalnya `dotnet ./MyGame.dll`. Image tidak menetapkan `ENTRYPOINT` tetap; Start command Altare mengganti `CMD` fallback sepenuhnya. Command dijalankan dari `/app/wwwroot`, jadi file DLL harus berada di `/app/wwwroot/NamaAplikasi.dll`. Pastikan project aplikasi dan resource-nya dipilih/dipublish saat build; Start command hanya menjalankan file yang sudah ada di image, bukan mengunggah aplikasi atau resource.

## Uji lokal

Perlu Docker Engine dengan Compose plugin:

```sh
docker compose up --build -d
```

Untuk menguji command aplikasi lain:

```sh
docker compose run --build --rm --service-ports app dotnet ./MyGame.dll
```

Uji endpoint starter web di <http://localhost/> dan `http://localhost/health`, lalu berhenti dengan:

```sh
docker compose down
```

Atau langsung build/run:

```sh
docker build -t dotnet10:latest .
docker run --rm -p 80:80 dotnet10:latest dotnet ./CamperVan.dll
```

Command dapat mengganti nilai default setelah nama image:

```sh
docker run --rm -p 80:80 dotnet10:latest dotnet ./MyGame.dll
```

Untuk repo dengan beberapa project, berikan build argument:

```sh
docker build --build-arg APP_PROJECT=src/CamperVan.csproj -t dotnet10:latest .
```

## Deploy ke Altare

Push perubahan ke branch `main`. GitHub Actions membangun image `linux/amd64` dan menerbitkannya ke GHCR:

```text
ghcr.io/rakadev2012/dotnet10:latest
```

Di Altare pilih **Apps → New app → Docker image**, masukkan image tersebut, lalu **Check**. Pilih port **80** untuk app web/API/WebSocket dan isi Start command, misalnya `dotnet ./NamaAplikasi.dll`. Untuk worker/console yang tidak menerima HTTP, biarkan pilihan port kosong. Image GHCR harus **Public** agar bisa ditarik tanpa registry login. Aktifkan **Update automatically** agar tag `latest` diperiksa berkala.

Opsional via CLI Altare:

```sh
altr docker create dotnet10 ghcr.io/rakadev2012/dotnet10:latest --port 80 --auto-update
```

Image ini menyertakan **aplikasi CamperVan v3.65 lengkap** (server ASP.NET Core 10 + game Three.js, termasuk `three.min.js` r149 lokal), menghasilkan `CamperVan.dll`, melayani game di `/`, API di `/api/...`, WebSocket multiplayer di port yang sama, dan `/health`. Data pemain (akun, dunia, musik) ada di `/data` (`Data__Dir`); pasang sebagai volume agar tidak hilang saat container dibuat ulang. Isi `Music__AdminKey` (min. 8 karakter) untuk membuka `/musik-admin` dan `/admin`. Ganti project di repo dengan aplikasi .NET 10 Anda; nama assembly tidak perlu di-hardcode di Dockerfile. Untuk web apps, letakkan `wwwroot` di dalam folder project web (sejajar dengan `.csproj`). Untuk WebSocket di browser yang mengakses halaman HTTPS, gunakan `wss://`; dokumentasi Altare menyatakan koneksi WSS memerlukan proxy di depan yang menangani TLS.

## Referensi

[Microsoft ASP.NET Core Runtime image](https://mcr.microsoft.com/artifact/mar/dotnet/aspnet/about) · [Microsoft containerize .NET apps](https://learn.microsoft.com/en-us/dotnet/core/docker/build-container) · [Altare Docker Apps](https://docs.altare.gg/apps/docker) · [Altare WebSockets](https://altare.gg/en/help/apps/websockets)
