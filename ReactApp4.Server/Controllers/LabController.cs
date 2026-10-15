using Microsoft.AspNetCore.Mvc;
using System;
using System.Linq;
using System.Net.Http;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;

namespace ReactApp4.Server.Controllers
{
    /// <summary>
    /// The Lab lives on the pipeline host (sportsdata/lab). This forwards GET
    /// /api/lab/{path}?{query} there with the shared key, so the browser only ever talks
    /// to this origin and the warehouse never sees a browser.
    ///
    /// Access (2026-10-07) is per tool, not one blanket Pro gate:
    ///   - meta/players/health: open support calls — the page needs them to render at all.
    ///   - prop, fair, parlay, log, usage: any signed-in Discord member. The warehouse
    ///     meters free members (3 distinct lookups a day per pool, shared with the
    ///     Discord bots) from the identity forwarded here; Pro is unlimited.
    ///   - everything else (the stats tables): Lab Pro only, as before.
    /// With no Discord secrets configured nothing is gated and no identity is forwarded,
    /// so the Lab API meters nobody — the same never-silently-locked rule ProGate uses.
    /// Config: LAB_API_URL (e.g. http://host:8080), LAB_API_KEY.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class LabController : ControllerBase
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
        private static readonly string[] OpenPaths = { "health", "meta", "players" };
        // The free tools, each metered by the Lab API (3 distinct lookups a day per pool):
        // the prop tool, and the price-check family -- a fair price at a line, the whole
        // ladder when no line is given, a parlay slip, a game log. "ladder" was missing until
        // 2026-10-15, so "Show the ladder" answered 403 to a free member while the header
        // still promised 3 free lookups. Anything else past the open paths is Lab Pro.
        private static readonly string[] MeteredPaths = { "prop", "fair", "ladder", "parlay", "log", "usage" };
        private readonly IConfiguration _cfg;

        public LabController(IConfiguration cfg)
        {
            _cfg = cfg;
        }

        [HttpGet("{**path}")]
        public async Task<IActionResult> Forward(string path, CancellationToken ct)
        {
            var baseUrl = (_cfg["LAB_API_URL"] ?? "").TrimEnd('/');
            if (string.IsNullOrEmpty(baseUrl))
                return StatusCode(503, new { detail = "The Lab API is not configured on this host (LAB_API_URL)." });
            if (string.IsNullOrEmpty(path) || path.Contains("..") || path.StartsWith("/"))
                return BadRequest(new { detail = "bad path" });

            var head = path.Split('/')[0].ToLowerInvariant();
            var gated = DiscordAuthController.GateEnabled(_cfg);
            var authed = User?.Identity?.IsAuthenticated == true;
            var pro = ProGateAttribute.IsPro(User, _cfg);
            if (gated && !OpenPaths.Contains(head))
            {
                if (!authed)
                    return StatusCode(401, new { error = "login_required", message = "Log in with Discord: free members get 3 lookups a day; Lab Pro is unlimited." });
                if (!MeteredPaths.Contains(head) && !pro)
                    return StatusCode(403, new { error = "pro_required", message = "Lab Pro members only. Subscribe at sportsbettinglab.bet/pro." });
            }

            var url = baseUrl + "/lab/" + path + Request.QueryString.Value;
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            var key = _cfg["LAB_API_KEY"];
            if (!string.IsNullOrEmpty(key)) req.Headers.Add("X-Lab-Key", key);
            if (gated && authed)
            {
                // the warehouse meter is keyed by the Discord user id frozen into the JWT;
                // the admin JWT has no NameIdentifier and IsPro covers it, so it goes unmetered
                var id = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                if (!string.IsNullOrEmpty(id)) req.Headers.Add("X-User-Key", "discord:" + id);
                req.Headers.Add("X-User-Pro", pro ? "true" : "false");
            }
            try
            {
                using var res = await Http.SendAsync(req, ct);
                var body = await res.Content.ReadAsStringAsync(ct);
                return new ContentResult
                {
                    StatusCode = (int)res.StatusCode,
                    Content = body,
                    ContentType = res.Content.Headers.ContentType?.ToString() ?? "application/json"
                };
            }
            catch (TaskCanceledException)
            {
                return StatusCode(504, new { detail = "The Lab API did not answer in time." });
            }
            catch (HttpRequestException e)
            {
                return StatusCode(502, new { detail = "The Lab API is unreachable: " + e.Message });
            }
        }
    }
}
