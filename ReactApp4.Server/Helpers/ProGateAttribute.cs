using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using System.Security.Claims;

namespace ReactApp4.Server.Controllers
{
    /// <summary>
    /// Lab Pro gate for the prop tools and the stats tables. Passes everyone while
    /// DISCORD_CLIENT_ID is unset (the gate is a deploy-time switch, not a code change);
    /// once set, requires a bearer token whose "pro" claim is true, or the admin login.
    /// 401 without a token, 403 with a token that is not Pro -- the client tells the two
    /// apart ("log in" versus "subscribe").
    /// </summary>
    public class ProGateAttribute : Attribute, IAuthorizationFilter
    {
        public static bool IsPro(ClaimsPrincipal user, IConfiguration cfg)
        {
            if (user?.Identity?.IsAuthenticated != true) return false;
            if (user.FindFirst("pro")?.Value == "true") return true;
            var admin = cfg["AdminCredentials:Username"];
            return !string.IsNullOrEmpty(admin) && user.Identity.Name == admin;
        }

        public void OnAuthorization(AuthorizationFilterContext context)
        {
            var cfg = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>();
            if (!DiscordAuthController.GateEnabled(cfg)) return;
            var user = context.HttpContext.User;
            if (user?.Identity?.IsAuthenticated != true)
            {
                context.Result = new ObjectResult(new { error = "login_required", message = "Lab Pro: log in with Discord." }) { StatusCode = 401 };
                return;
            }
            if (!IsPro(user, cfg))
            {
                context.Result = new ObjectResult(new { error = "pro_required", message = "Lab Pro members only. Subscribe in the Discord." }) { StatusCode = 403 };
            }
        }
    }
}
