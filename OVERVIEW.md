Material You builds a light and dark Paseo theme from your wallpaper with Material 3 dynamic color. It can also show the wallpaper behind the workspace, separate split panes into rounded tiles, and draw buttons, menus, dialogs, and the composer with Material 3 colors and shapes.

## Setup

Requires Paseo 0.23.0 or later. Select Material You in Settings > Appearance. Then open Material You at the top of the sidebar to add a wallpaper and adjust brightness, opacity, dim, and blur. Until you add one, the theme uses a default color.

## What it changes

- **Color source**: an image you add, a path to a JPEG or PNG file, or a TOML theme file.
- **Wallpaper**: download a random image, or change the wallpaper automatically every 10 minutes to every day.
- **Sidebar**: collapses to a rail of project icons. A ring marks a project with running agents, and a dot marks one that needs a reply, failed, or has news.
- **Windows**: settings, plugins, schedules, and screens that plugins open from the top of the sidebar appear as a centered window over the workspace. Click outside or press Esc to close it. The conversation behind the window pauses until you close it.

Tiles, the backdrop, and the icon rail can each be turned off. The plugin's screens are in English and Korean.

## Data and network

Images and theme files are read on the daemon machine and sent only to your connected Paseo apps. Images you add are copied to the plugin data folder on that machine.

The plugin connects to the internet only for random wallpapers, when you press the button or at each interval if automatic change uses random images. By default it downloads a safe-rated image from konachan.net. You can set your own image or JSON API URL instead; its images are not filtered by rating. The URL is saved as plain text in the plugin settings, including any API key in it.

## Limits

Everything except the colors works in the desktop and web apps only. It relies on Paseo's current page structure, so a Paseo update can break it. Mobile apps get the colors only. In app windows smaller than 900 by 560, the windows fill the screen as usual.
