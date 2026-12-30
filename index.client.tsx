import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AppearanceSettings } from "./client/settings";
import { startTheme } from "./client/theme";

export default function contribute(client: PluginClientContext) {
  client.addSettingsScreen({
    id: "appearance",
    title: "Material You",
    icon: "Palette",
    Component: AppearanceSettings,
  });
  return startTheme(client);
}
