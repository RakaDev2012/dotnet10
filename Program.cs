var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/", () => Results.Ok(new
{
    name = "dotnet10",
    message = "ASP.NET Core 10 is running.",
    environment = app.Environment.EnvironmentName
}));

app.MapGet("/health", () => Results.Ok(new { status = "healthy" }));

app.Run();
