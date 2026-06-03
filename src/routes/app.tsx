import { createFileRoute } from "@tanstack/react-router";
import { AnalyticsConsole } from "@/components/app/AnalyticsConsole";
import { AppShell } from "@/components/shell/AppShell";
import { z } from "zod";

const appSearchSchema = z.object({
  urls: z.array(z.string()).optional(),
});

export const Route = createFileRoute("/app")({
  validateSearch: appSearchSchema,
  component: AppRoute,
  head: () => ({
    meta: [
      { title: "SalesSig — Review Analytics" },
      {
        name: "description",
        content: "Paste review URLs and get predictive trends, positive clusters, and negative spikes — quality-first analysis in about 90 seconds.",
      },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter+Tight:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap",
      },
    ],
  }),
});

function AppRoute() {
  return (
    <AppShell liveLabel="Review analytics">
      <AnalyticsConsole />
    </AppShell>
  );
}
