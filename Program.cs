var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

var apiMethods = new[] { "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS" };
app.MapMethods("/api", apiMethods, (HttpContext context) =>
{
    context.Response.Headers["Allow"] = string.Join(", ", apiMethods);

    IResult response;
    if (HttpMethods.IsOptions(context.Request.Method))
    {
        response = Results.NoContent();
    }
    else if (HttpMethods.IsHead(context.Request.Method))
    {
        response = Results.Ok();
    }
    else
    {
        response = Results.Ok(new
        {
            name = "CamperVan",
            method = context.Request.Method,
            message = "ASP.NET Core 10 is running.",
            environment = app.Environment.EnvironmentName
        });
    }

    return response;
});

app.MapGet("/health", () => Results.Ok(new { status = "healthy" }));

app.Run();
