# .NET 10 ASP.NET Core Docker image

Starter image untuk API ASP.NET Core berbasis image resmi Microsoft .NET 10 LTS. Dockerfile memakai **SDK `10.0` saat build** dalam multi-stage build, lalu hanya menyalin hasil publish ke **ASP.NET Core runtime `10.0`** pada image akhir. Tag `10.0` mengikuti patch servicing terbaru .NET 10 dari Microsoft Container Registry.

Image berjalan sebagai user non-root, memakai environment produksi, dan melayani HTTP pada **port 8080** (default image ASP.NET resmi, cocok dengan Altare Docker Apps). Project menghasilkan assembly `CamperVan.dll`, menyajikan halaman `wwwroot/index.html` di `/`, serta menyediakan `GET /api` dan `GET /health`.

## Isi repo

- `Dockerfile` — build aplikasi dan image runtime multi-stage.
- `Program.cs`, `dotnet10.csproj` — contoh minimal API .NET 10, dikompilasi sebagai `CamperVan.dll`.
- `wwwroot/` — template halaman awal statis; `index.html` dan `css/site.css` ikut diterbitkan bersama aplikasi.
- `docker-compose.yml` — uji lokal.
- `.github/workflows/publish-image.yml` — build/publish `linux/amd64` ke GHCR saat push ke `main` atau tag versi.

## Uji lokal

Perlu Docker Engine dengan Compose plugin:

```sh
docker compose up --build -d
```

Cek halaman dan endpoint:

```sh
curl http://localhost:8080/
curl http://localhost:8080/api
curl http://localhost:8080/health
```

Untuk berhenti:

```sh
docker compose down
```

Atau langsung build dan run:

```sh
docker build -t dotnet10:latest .
docker run --rm -p 8080:8080 dotnet10:latest
```

## Deploy ke Altare

1. Hubungkan repo ini dengan GitHub Actions dan pastikan workflow `Build and publish .NET 10 image` diizinkan berjalan. Push ke branch `main`; workflow akan membangun image untuk `linux/amd64` dan menerbitkannya ke:
   `ghcr.io/rakadev2012/dotnet10:latest`
2. Pada penerbitan pertama, pastikan package GHCR berstatus **Public** (GitHub **Packages → dotnet10 → Package settings**) agar Altare dapat menarik image tanpa kredensial registry.
3. Di Altare pilih **Apps → New app → Docker image**, masukkan `ghcr.io/rakadev2012/dotnet10:latest`, lalu pilih **Check**.
4. Pilih **port `8080`**, isi nama, lokasi, dan ukuran app, lalu buat app. Aktifkan **Update automatically** untuk mengambil perubahan tag secara otomatis.
5. Folder website ada di `wwwroot/`, sejajar dengan file project. Ganti `wwwroot/index.html` dan `wwwroot/css/site.css` sesuai kebutuhan. Push ke `main`; workflow akan memperbarui image `latest`.

Dengan CLI Altare (setelah `altr` terpasang dan terautentikasi):

```sh
altr docker create dotnet10 ghcr.io/rakadev2012/dotnet10:latest --port 8080 --auto-update
```

Jangan mengubah port target Altare ke port host lokal lain: aplikasi di dalam container mendengarkan `8080`. Jika aplikasi membutuhkan database atau rahasia, masukkan connection string/token melalui environment variables Altare, bukan ke repo atau image.

## Versi dan referensi

Image memakai `mcr.microsoft.com/dotnet/sdk:10.0` dan `mcr.microsoft.com/dotnet/aspnet:10.0`; `10.0` adalah tag versi major/minor yang diperbarui oleh Microsoft untuk servicing release .NET 10. Build workflow khusus menargetkan `linux/amd64`, platform yang didukung Altare Docker Apps.

Referensi: [Microsoft ASP.NET Core Runtime image](https://mcr.microsoft.com/artifact/mar/dotnet/aspnet/about) · [Microsoft containerize .NET apps](https://learn.microsoft.com/en-us/dotnet/core/docker/build-container) · [Altare Docker Apps](https://docs.altare.gg/apps/docker)
