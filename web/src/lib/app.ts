/** Product name, shown in the sidebar and page titles. Change it here only
 * (plus the static <title> in index.html, used before the app loads). */
export const APP_NAME = 'CareView'

/** Browser tab title for a page: "Patients · CareView". */
export function pageTitle(page?: string): string {
  return page ? `${page} · ${APP_NAME}` : APP_NAME
}
