// The address bar is the only viewer state that survives a reload: #/<QU>_<KH>[/group-<id>] and #/huanuco.
export const DEFAULT_KEY = "QU0442_KH0457";

// "QU0399_KH0001_3d.html#group-1015901" -> { key: "QU0399_KH0001", group: "1015901" }
export function parseHref(href) {
  const match = /^(QU\d+_[A-Z]+\d+)(?:_3d\.html)?(?:#group-(\d+))?/.exec(href || "");
  return match ? { key: match[1], group: match[2] ?? null } : null;
}

export const pageKey = (page) => page.replace(/_3d\.html$/, "");

export function parseRoute(hash) {
  const [, key, group] = /^#\/(QU\d+_[A-Z]+\d+)(?:\/group-(\d+))?/.exec(hash) || [];
  return { key: key || DEFAULT_KEY, group: group ?? null, page: hash.startsWith("#/huanuco") ? "huanuco" : "viewer" };
}

export const recordHref = ({ key, group }) => `#/${key}${group ? `/group-${group}` : ""}`;
