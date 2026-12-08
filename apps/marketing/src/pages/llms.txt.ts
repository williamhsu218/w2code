import type { APIRoute } from "astro";

import { GITHUB_REPOSITORY_URL, EXPO_SOURCE_URL, NITRO_SOURCE_URL } from "../lib/site";
import { absoluteUrl, SITE_TAGLINE } from "../lib/seo";

export const GET: APIRoute = () =>
  new Response(
    `# W2 Code

> ${SITE_TAGLINE}. Run your coding agents on your own machine and connect from a desktop, browser or mobile client.

- [Documentation](${absoluteUrl("/docs")})
- [Source and issues](${GITHUB_REPOSITORY_URL})
- [Releases](${GITHUB_REPOSITORY_URL}/releases)
- [Expo client source](${EXPO_SOURCE_URL})
- [Nitro client source](${NITRO_SOURCE_URL})
`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
