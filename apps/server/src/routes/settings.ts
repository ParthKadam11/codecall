import { SettingsUpdateSchema } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import { getSettingsView, updateSettings } from "../settings.js";

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/settings", async () => getSettingsView());

  app.put("/api/settings", async (req, reply) => {
    const parsed = SettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_settings",
        message: parsed.error.issues[0]?.message ?? "Invalid settings payload",
      });
    }
    const view = await updateSettings(parsed.data);
    return view;
  });
}
