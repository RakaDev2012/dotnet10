# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY . .
ARG APP_PROJECT
RUN set -eu; \
    project="${APP_PROJECT:-}"; \
    if [ -z "$project" ]; then \
      projects="$(find . -type f -name '*.csproj' -not -path '*/bin/*' -not -path '*/obj/*' -print)"; \
      count="$(printf '%s\n' "$projects" | grep -c . || true)"; \
      if [ "$count" -ne 1 ]; then \
        echo "Set APP_PROJECT to the relative path of the .csproj (found $count projects)." >&2; \
        exit 1; \
      fi; \
      project="$(printf '%s\n' "$projects" | sed -n '1p')"; \
    fi; \
    if [ ! -f "$project" ]; then \
      echo "APP_PROJECT not found: $project" >&2; \
      exit 1; \
    fi; \
    dotnet publish "$project" \
      --configuration Release \
      --output /app/publish \
      /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app/wwwroot
COPY --from=build /app/publish/ ./

# Data pemain (akun, dunia, musik) disimpan di /data agar bisa dipasang sebagai volume.
ENV Data__Dir=/data \
    ASPNETCORE_HTTP_PORTS=80 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_HOSTBUILDER__RELOADCONFIGONCHANGE=false \
    DOTNET_USE_POLLING_FILE_WATCHER=1

RUN mkdir -p /data
VOLUME /data
EXPOSE 80
USER 0
# Altare Start command replaces this default CMD when one is configured.
CMD ["dotnet", "./CamperVan.dll"]
