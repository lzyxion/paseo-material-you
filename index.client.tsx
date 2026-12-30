import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AppearanceSettings } from "./client/settings";
import { createStudio, STUDIO, StudioItem } from "./client/studio";
import { startTheme } from "./client/theme";

export default function contribute(client: PluginClientContext) {
  client.addSettingsScreen({
    id: "appearance",
    title: "Material You",
    icon: "Palette",
    Component: AppearanceSettings,
  });
  client.addScreen({
    id: STUDIO,
    title: "Material You",
    Component: createStudio(() => client.openSettings("appearance")),
  });
  client.addSidebarHeaderItem({ id: STUDIO, title: "Material You", Component: StudioItem });
  return startTheme(client);
}
