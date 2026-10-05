using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json.Linq;
using Microsoft.IdentityModel.Tokens;
using System;
using System.Collections.Generic;
using System.IdentityModel.Tokens.Jwt;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace ReactApp4.Server.Controllers
{
    /// <summary>
    /// Lab Pro sign-in: "Log in with Discord". One subscription (Discord Server Subscriptions)
    /// grants a Pro role; this exchanges a Discord OAuth2 code for the member's roles in our
    /// server and issues our own JWT carrying a "pro" claim. We never store a card or a
    /// Discord token: the access token is used for two reads and dropped.
    ///
    /// Configuration (environment / fly secrets): DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET,
    /// DISCORD_GUILD_ID, DISCORD_PRO_ROLE_IDS (comma-separated), DISCORD_REDIRECT_URI.
    /// The whole gate (see ProGateAttribute) is off until DISCORD_CLIENT_ID is set, so the
    /// explorer keeps working exactly as before on a host without the secrets.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class DiscordAuthController : ControllerBase
    {
        private static readonly HttpClient Http = new HttpClient();
        private const string StateCookie = "kh_oauth_state";
        private const string DiscordApi = "https://discord.com/api/v10";
        private readonly IConfiguration _cfg;

        public DiscordAuthController(IConfiguration cfg)
        {
            _cfg = cfg;
        }

        public static bool GateEnabled(IConfiguration cfg) =>
            !string.IsNullOrWhiteSpace(cfg["DISCORD_CLIENT_ID"]);

        public static HashSet<string> ProRoleIds(IConfiguration cfg) =>
            (cfg["DISCORD_PRO_ROLE_IDS"] ?? "")
                .Split(new[] { ',', ' ', ';' }, StringSplitOptions.RemoveEmptyEntries)
                .Select(s => s.Trim()).ToHashSet();

        /// <summary>What the client needs to decide what to render: is the gate on, and is
        /// the caller (by bearer token, if any) a Pro member.</summary>
        [HttpGet("status")]
        public IActionResult Status()
        {
            var enabled = GateEnabled(_cfg);
            var authed = User?.Identity?.IsAuthenticated == true;
            var pro = authed && ProGateAttribute.IsPro(User, _cfg);
            return Ok(new
            {
                enabled,
                authenticated = authed,
                pro,
                user = authed ? User.Identity?.Name : null,
                proRolesConfigured = ProRoleIds(_cfg).Count > 0
            });
        }

        [HttpGet("login")]
        public IActionResult Login()
        {
            if (!GateEnabled(_cfg))
                return Redirect("/pro?error=not_configured");
            var state = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
            Response.Cookies.Append(StateCookie, state, new CookieOptions
            {
                HttpOnly = true, Secure = true, SameSite = SameSiteMode.Lax,
                Expires = DateTimeOffset.UtcNow.AddMinutes(10), Path = "/"
            });
            var url = "https://discord.com/oauth2/authorize"
                      + "?client_id=" + Uri.EscapeDataString(_cfg["DISCORD_CLIENT_ID"] ?? "")
                      + "&redirect_uri=" + Uri.EscapeDataString(RedirectUri())
                      + "&response_type=code&scope=" + Uri.EscapeDataString("identify guilds.members.read")
                      + "&state=" + state + "&prompt=none";
            return Redirect(url);
        }

        [HttpGet("callback")]
        public async Task<IActionResult> Callback(string? code, string? state, string? error)
        {
            if (!GateEnabled(_cfg))
                return Redirect("/pro?error=not_configured");
            if (!string.IsNullOrEmpty(error) || string.IsNullOrEmpty(code))
                return Redirect("/pro?error=" + Uri.EscapeDataString(error ?? "no_code"));
            var expected = Request.Cookies[StateCookie];
            Response.Cookies.Delete(StateCookie);
            if (string.IsNullOrEmpty(expected) || expected != state)
                return Redirect("/pro?error=state");

            // 1. code -> access token
            var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = _cfg["DISCORD_CLIENT_ID"] ?? "",
                ["client_secret"] = _cfg["DISCORD_CLIENT_SECRET"] ?? "",
                ["grant_type"] = "authorization_code",
                ["code"] = code,
                ["redirect_uri"] = RedirectUri(),
            });
            var tokenRes = await Http.PostAsync(DiscordApi + "/oauth2/token", form);
            if (!tokenRes.IsSuccessStatusCode)
                return Redirect("/pro?error=token_exchange");
            var tokenJson = JObject.Parse(await tokenRes.Content.ReadAsStringAsync());
            var access = tokenJson["access_token"]?.ToString();
            if (string.IsNullOrEmpty(access))
                return Redirect("/pro?error=token_exchange");

            // 2. who is this, and what roles do they hold in our server
            var me = await GetJson(DiscordApi + "/users/@me", access);
            if (me == null)
                return Redirect("/pro?error=identify");
            var userId = me["id"]?.ToString() ?? "";
            var username = me["global_name"]?.ToString();
            if (string.IsNullOrEmpty(username)) username = me["username"]?.ToString() ?? "discord user";

            var guild = _cfg["DISCORD_GUILD_ID"] ?? "";
            var member = await GetJson(DiscordApi + "/users/@me/guilds/" + guild + "/member", access);
            var roles = member?["roles"]?.Select(r => r.ToString()).ToHashSet() ?? new HashSet<string>();
            var isMember = member != null;
            var pro = roles.Overlaps(ProRoleIds(_cfg));

            // 3. our own token: the client keeps it, the API checks it on every gated call
            var jwt = IssueJwt(userId, username, pro, isMember);
            return Redirect("/pro#token=" + jwt);
        }

        private string RedirectUri()
        {
            var configured = _cfg["DISCORD_REDIRECT_URI"];
            if (!string.IsNullOrWhiteSpace(configured)) return configured;
            return $"{Request.Scheme}://{Request.Host}/api/DiscordAuth/callback";
        }

        private static async Task<JObject?> GetJson(string url, string bearer)
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
            var res = await Http.SendAsync(req);
            if (!res.IsSuccessStatusCode) return null;
            return JObject.Parse(await res.Content.ReadAsStringAsync());
        }

        private string IssueJwt(string userId, string username, bool pro, bool member)
        {
            var claims = new[]
            {
                new Claim(ClaimTypes.Name, username),
                new Claim(ClaimTypes.NameIdentifier, userId),
                new Claim("pro", pro ? "true" : "false"),
                new Claim("member", member ? "true" : "false"),
                new Claim("provider", "discord"),
            };
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_cfg["Jwt:Key"] ?? ""));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
            // Pro status is re-checked at every login; a month is long enough that a member
            // is not asked to sign in weekly, short enough that a lapsed subscription lapses.
            var token = new JwtSecurityToken(
                issuer: _cfg["Jwt:Issuer"], audience: _cfg["Jwt:Audience"], claims: claims,
                expires: DateTime.UtcNow.AddDays(30), signingCredentials: creds);
            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}
