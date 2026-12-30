Material You builds a light and dark Paseo theme from your wallpaper with Material 3 dynamic color, and updates the theme when the wallpaper changes. It can also show the wallpaper behind the workspace and separate split panes into rounded tiles. Buttons, tabs, menus, dialogs, switches, and the composer follow Material 3 color roles and shapes.

The sidebar collapses to an icon rail. Projects and workspaces stay at the same height as in the expanded sidebar, which keeps Paseo's own layout. Items, icons, and sidebar views from other plugins stay reachable from the rail.

Paseo settings open as a centered window over the workspace instead of filling the screen.

## Setup

Select Material You in Settings > Appearance. Choose the color source in the plugin settings: the Windows desktop wallpaper, an image you add in the settings, a path to a JPEG or PNG file, or a TOML theme file.

## Limits

The wallpaper backdrop, tiles, and component shapes work in the desktop and web apps only, and rely on Paseo's current page structure, so a Paseo update can break them. Images are read on the daemon machine and sent only to your connected Paseo apps. Images you add are copied to the plugin data folder on the daemon machine. The random wallpaper button downloads one safe-rated image from konachan.net each time you press it. If you turn on automatic change with random wallpapers, it also downloads one at each interval. The plugin makes no other network requests.
