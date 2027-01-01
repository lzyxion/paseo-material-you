/** 사용자에게 보일 수 있는 오류. 서버와 로그는 영어로 쓰고, 화면에서는 앱의 언어로 바꿔 보여 준다. */
export const ERRORS = {
  settingsUnreadable: "Could not read the saved settings",
  wallpaperChanged: "The background picture has changed",
  wallpaperInUse: "The wallpaper in use cannot be deleted",
  imageTooLarge: "The image is larger than 50 MB",
  notAnImage: "This is not a supported image file",
  decodeFormat: "Colors can only be extracted from JPEG and PNG images",
  pickWallpaper: "Choose one of your wallpapers",
  addFormat: "Only JPEG and PNG images can be added",
  pathMissing: "Set a file path in the settings",
  pathRelative: "The file path must be absolute",
  noColorSource: "There is no image or source color to build the theme from",
  transparentImage: "The image has no opaque pixels",
  noMatch: "No matching image was found. Try again",
  badUrl: "The random image URL is not valid",
  noImageUrl: "The response contains no image URL",
  noUsableImage: "None of the URLs in the response returned a JPEG or PNG image",
  downloadFormat: "Only JPEG and PNG images can be downloaded",
  badResponse: "The response is neither an image nor JSON",
  notToml: "The theme file is not valid TOML",
  fileTooLarge: "The file is too large",
  downloadFailed: "Could not download the image",
  cannotOpen: "This image cannot be opened",
  cannotConvert: "Could not convert the image",
} as const;
export type ErrorCode = keyof typeof ERRORS;

export function failure(code: ErrorCode, detail = ""): Error {
  return new Error(detail ? `${ERRORS[code]} (${detail})` : ERRORS[code]);
}
