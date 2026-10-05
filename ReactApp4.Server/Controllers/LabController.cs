using Microsoft.AspNetCore.Mvc;
using System;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

namespace ReactApp4.Server.Controllers
{
    /// <summary>
    /// Lab Pro: the prop tool and the stats tables for every sport and season live on the
    /// pipeline host (sportsdata/lab). This forwards GET /api/lab/{path}?{query} there with
    /// the shared key, after the same Pro gate the classic tools use, so the browser only
    /// ever talks to this origin and the warehouse never sees a browser.
    /// Config: LAB_API_URL (e.g. http://host:8080), LAB_API_KEY.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [ProGate]
    public class LabController : ControllerBase
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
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
            var url = baseUrl + "/lab/" + path + Request.QueryString.Value;
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            var key = _cfg["LAB_API_KEY"];
            if (!string.IsNullOrEmpty(key)) req.Headers.Add("X-Lab-Key", key);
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
