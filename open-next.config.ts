import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Defaults: no ISR cache needed, because content pages read D1 on each request.
export default defineCloudflareConfig();
