# Flexible .NET 10 Docker image

Image ini membangun project .NET 10 dengan **SDK `10.0`** lalu menjalankannya pada **ASP.NET Core Runtime `10.0`** resmi Microsoft. Base ASP.NET runtime juga mencakup .NET runtime sehingga satu image dapat menjalankan aplikasi framework-dependent .NET 10 untuk **ASP.NET Core web/API, worker service, dan console app** di Linux. Tag `10.0` mengikuti patch servicing terbaru dari Microsoft Container Registry.

Image akhir lebih kecil daripada SDK image, berjalan sebagai user non-root, dan menaruh seluruh hasil publish di **`/app/wwwroot`**. Direktori itu juga menjadi working directory container. Launcher otomatis memilih assembly dari satu file `.runtimeconfig.json` di sana, atau gunakan `APP_DLL`/Start command untuk memilihnya. Untuk aplikasi web, port default adalah **8080**. Worker dan console app tidak perlu port.

Untuk mencegah error batas `inotify` di host/container, image menonaktifkan reload otomatis file konfigurasi (`DOTNET_HOSTBUILDER__RELOADCONFIGONCHANGE=false`) dan mengaktifkan polling untuk watcher `PhysicalFileProvider` (`DOTNET_USE_POLLING_FILE_WATCHER=1`). Aplikasi tetap membaca konfigurasi saat startup; perubahan konfigurasi berbasis file memerlukan restart container.

> `wwwroot` pada image ini (`/app/wwwroot`) adalah direktori aplikasi hasil publish: DLL utama, file `.deps.json`, `.runtimeconfig.json`, serta file aplikasi lainnya berada di sana. Untuk project web, folder konten statis sumber bernama `wwwroot` ikut dipaketkan sebagai subfolder `/app/wwwroot/wwwroot`.

## Build project yang dipilih

Secara default Dockerfile mencari tepat satu `.csproj` di repo. Bila hanya ada satu project, project tersebut otomatis dipublish. Bila repo memiliki beberapa `.csproj`, tentukan project yang akan dibangun pada GitHub:

**Settings → Secrets and variables → Actions → Variables → New repository variable**

- Name: `APP_PROJECT`
- Value: path relatif ke project, misalnya `src/CamperVan.csproj`

Workflow meneruskan nilai itu sebagai build argument. Pastikan project menargetkan `net10.0` dan berjalan di Linux. Jangan menyimpan kredensial di project atau image.

## Memilih aplikasi saat container berjalan

Jika hasil publish hanya memiliki satu aplikasi, launcher akan menemukan DLL-nya sendiri. Untuk memilih nama tertentu, tambahkan environment variable Altare:

- Name: `APP_DLL`
- Value: `CamperVan.dll` (atau nama DLL lain dari hasil publish)

Nilai `CamperVan` tanpa akhiran `.dll` juga diterima. Alternatifnya, masukkan Start command `dotnet ./CamperVan.dll`. Container menjalankan command dari working directory `/app/wwwroot`, sehingga DLL yang dipanggil berada di `/app/wwwroot/CamperVan.dll`. Command dari platform akan dijalankan sebagai pengganti deteksi otomatis.

## Uji lokal

Perlu Docker Engine dengan Compose plugin:

```sh
docker compose up --build -d
```

Untuk menjalankan DLL tertentu:

```sh
APP_DLL=CamperVan.dll docker compose up --build
```

Uji endpoint starter web di <http://localhost:8080/> dan `http://localhost:8080/health`, lalu berhenti dengan:

```sh
docker compose down
```

Atau langsung build/run:

```sh
docker build -t dotnet10:latest .
docker run --rm -p 8080:8080 dotnet10:latest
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

Di Altare pilih **Apps → New app → Docker image**, masukkan image tersebut, lalu **Check**. Pilih port **8080** untuk app web/API. Untuk worker/console yang tidak menerima HTTP, biarkan pilihan port kosong. Image GHCR harus **Public** agar bisa ditarik tanpa registry login. Aktifkan **Update automatically** agar tag `latest` diperiksa berkala.

Opsional via CLI Altare:

```sh
altr docker create dotnet10 ghcr.io/rakadev2012/dotnet10:latest --port 8080 --auto-update
```

Image saat ini menyertakan starter web CamperVan, menghasilkan `CamperVan.dll`, serta melayani `wwwroot/index.html` di `/`, `/api`, dan `/health`. Ganti project di repo dengan aplikasi .NET 10 Anda; nama assembly tidak perlu di-hardcode di Dockerfile. Untuk web apps, letakkan `wwwroot` di dalam folder project web (sejajar dengan `.csproj`).

## Referensi

[Microsoft ASP.NET Core Runtime image](https://mcr.microsoft.com/artifact/mar/dotnet/aspnet/about) · [Microsoft containerize .NET apps](https://learn.microsoft.com/en-us/dotnet/core/docker/build-container) · [Altare Docker Apps](https://docs.altare.gg/apps/docker)
