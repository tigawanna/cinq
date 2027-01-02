/**
 * One icon vocabulary for both renderers:
 * - Compose (`<Icon source>`): Material vector drawables in /assets/icons/*.xml
 * - RN fallback: the same glyph from @react-native-vector-icons/material-icons
 */
export const composeIcons = {
  search: require("../../../../assets/icons/search.xml"),
  close: require("../../../../assets/icons/close.xml"),
  tune: require("../../../../assets/icons/tune.xml"),
  view_list: require("../../../../assets/icons/view_list.xml"),
  view_module: require("../../../../assets/icons/view_module.xml"),
  account_circle: require("../../../../assets/icons/account_circle.xml"),
  logout: require("../../../../assets/icons/logout.xml"),
  login: require("../../../../assets/icons/login.xml"),
  arrow_back: require("../../../../assets/icons/arrow_back.xml"),
  refresh: require("../../../../assets/icons/refresh.xml"),
  star: require("../../../../assets/icons/star.xml"),
  movie: require("../../../../assets/icons/movie.xml"),
  tv: require("../../../../assets/icons/tv.xml"),
  more_vert: require("../../../../assets/icons/more_vert.xml"),
  check: require("../../../../assets/icons/check.xml"),
  bookmark: require("../../../../assets/icons/bookmark.xml"),
  bookmark_border: require("../../../../assets/icons/bookmark_border.xml"),
  explore: require("../../../../assets/icons/explore.xml"),
  task_alt: require("../../../../assets/icons/task_alt.xml"),
  edit: require("../../../../assets/icons/edit.xml"),
  delete: require("../../../../assets/icons/delete.xml"),
  content_paste: require("../../../../assets/icons/content_paste.xml"),
  group: require("../../../../assets/icons/group.xml"),
} as const;

/** Icons available to Compose `<Icon>` (need a vector drawable in /assets/icons). */
export type ComposeIconName = keyof typeof composeIcons;

/**
 * Material Icons font names for `<AppIcon>`. Every Compose icon has one; the
 * extra entries at the end are RN-only (no drawable yet).
 */
export const vectorIconNames = {
  search: "search",
  close: "close",
  tune: "tune",
  view_list: "view-list",
  view_module: "view-module",
  account_circle: "account-circle",
  logout: "logout",
  login: "login",
  arrow_back: "arrow-back",
  refresh: "refresh",
  star: "star",
  movie: "movie",
  tv: "tv",
  more_vert: "more-vert",
  check: "check",
  bookmark: "bookmark",
  bookmark_border: "bookmark-border",
  explore: "explore",
  task_alt: "task-alt",
  edit: "edit",
  delete: "delete-outline",
  content_paste: "content-paste",
  group: "group",
  settings: "settings",
  palette: "palette",
  dark_mode: "dark-mode",
  light_mode: "light-mode",
  brightness_auto: "brightness-auto",
  wallpaper: "wallpaper",
  info: "info-outline",
  person: "person",
  cloud: "cloud-queue",
  sync: "sync",
  folder: "folder-open",
  link: "link",
  cloud_off: "cloud-off",
  chevron_right: "chevron-right",
  key: "vpn-key",
  upload: "file-upload",
  download: "file-download",
  expand_more: "expand-more",
  expand_less: "expand-less",
  bookmark_add: "bookmark-add",
  add: "add",
  share: "share",
  lock: "lock-outline",
  sort: "swap-vert",
  notifications: "notifications-none",
  notifications_active: "notifications-active",
  notifications_off: "notifications-off",
  schedule: "schedule",
  public: "public",
  calendar: "calendar-month",
  history: "history",
  person_add: "person-add",
  push_pin: "push-pin",
} as const satisfies Record<ComposeIconName, string> & Record<string, string>;

export type AppIconName = keyof typeof vectorIconNames;
