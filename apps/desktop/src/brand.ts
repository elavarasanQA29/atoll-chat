// Atoll's brand for the desktop app, in one place. package.json (productName, desktopName),
// electron-builder.yml (appId, productName, the Mac usage strings) and the app's own pages
// (src/pages/*) repeat these values, since they can't import them: brand.test.ts keeps them in step.

/** What the app calls itself. */
export const PRODUCT_NAME = "Atoll";
/** The app's id: electron-builder.yml's appId, and the AppUserModelId Windows shows its notifications by. */
export const APP_ID = "com.atoll.chat";
/** The app's own pages' accent in the light appearance. */
export const THEME_COLOR = "#0b3b40";
/** The app's own pages' accent in the dark appearance. */
export const THEME_COLOR_DARK = "#2dd4bf";
/** What About and Help say of the app's license. Help > Licenses opens the LICENSE packaged with it. */
export const LICENSE_NOTICE = "Open-source software under the MIT License. See LICENSE for copyright notices.";
