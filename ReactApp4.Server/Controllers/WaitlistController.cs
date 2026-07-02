using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace ReactApp4.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class WaitlistController : ControllerBase
    {
        private readonly IConfiguration _configuration;

        public WaitlistController(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public class WaitlistDto
        {
            public string? Email { get; set; }
            public string? Source { get; set; }
        }

        [HttpPost]
        public async Task<IActionResult> Join([FromBody] WaitlistDto dto)
        {
            var email = dto?.Email?.Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(email) || !email.Contains('@') || email.Length > 254)
                return BadRequest(new { error = "Please enter a valid email." });

            var connectionString = _configuration.GetConnectionString("WebApiDatabase");
            try
            {
                using var connection = new NpgsqlConnection(connectionString);
                await connection.OpenAsync();

                const string sql = @"INSERT INTO waitlist (email, source)
                                     VALUES (@email, @source)
                                     ON CONFLICT (email) DO NOTHING;";

                using var cmd = new NpgsqlCommand(sql, connection);
                cmd.Parameters.AddWithValue("@email", email);
                cmd.Parameters.AddWithValue("@source", (object?)dto?.Source ?? DBNull.Value);
                await cmd.ExecuteNonQueryAsync();

                return Ok(new { ok = true });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message });
            }
        }
    }
}
