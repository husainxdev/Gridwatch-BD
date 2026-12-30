"""Single-process production entry point; migrations are a separate release step."""

import argparse
import ipaddress
import os

from release_common import load_settings, revision


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--workers",
        type=int,
        default=1,
        help="Uvicorn worker count (must remain 1 on Render 512MB tier).",
    )
    args = parser.parse_args(argv)
    if args.workers != 1:
        raise ValueError("Render 512MB memory limit requires --workers 1")
    return args


def main(argv=None):
    args = parse_args(argv)
    os.environ["RELEASE_REVISION"] = revision()
    settings = load_settings()
    if settings.app_env != "production":
        raise ValueError("Release entry point requires APP_ENV=production")
    port = int(os.environ.get("PORT", "10000"))
    if not 1 <= port <= 65535:
        raise ValueError("Invalid PORT")
    proxies = os.environ.get("TRUSTED_PROXY_IPS", "").strip()
    for item in proxies.split(",") if proxies else []:
        ipaddress.ip_network(item.strip(), strict=False)  # No arbitrary '*' trust.
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        workers=args.workers,
        proxy_headers=bool(proxies),
        forwarded_allow_ips=proxies,
        access_log=False,
        server_header=False,
    )


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError):
        raise SystemExit(
            "Production startup rejected: check configuration names and release instructions; no secrets displayed."
        ) from None
