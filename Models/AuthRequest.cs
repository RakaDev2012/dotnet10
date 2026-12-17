namespace CamperVan.Models;

public sealed record AuthRequest(string? Name, string? Password);

public sealed record RenameRequest(string? Name, int? No);

public sealed class BuyRequest { public string? Id { get; set; } public int Qty { get; set; } = 1; }

public sealed class ClaimRequest { public string? Id { get; set; } public string? D { get; set; } public string? T { get; set; } }
