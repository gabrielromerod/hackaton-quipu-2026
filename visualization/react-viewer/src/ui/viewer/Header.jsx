import { pageKey } from "../../domain/routes.js";
import { catalogLabel } from "../hooks/useCatalog.js";
import Icon from "../common/Icon.jsx";

// The title of the open quipu, the search over the catalog, the quipu switcher, the Huánuco page and the theme button.
export default function Header({ title, subtitle, catalog, activeKey, huanuco, dark, onToggleTheme }) {
  const { matches, search, setSearch } = catalog;
  const listed = matches.some((c) => pageKey(c.href) === activeKey);
  const huanucoLabel = huanuco?.rank != null ? `Huánuco #${huanuco.rank}` : "Huánuco ranking";
  return (
    <header className="hud-top">
      <div className="brand">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="switcher-wrap">
        <label className="sr-only" htmlFor="catalog-search">
          Search the quipu catalog
        </label>
        <input
          id="catalog-search"
          type="search"
          placeholder="Search QU, KH, place or #rank"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="sr-only" htmlFor="quipu-switcher">
          Open a quipu
        </label>
        <select id="quipu-switcher" value={activeKey} onChange={(e) => (location.hash = `#/${e.target.value}`)}>
          {!listed && <option value={activeKey}>{title}</option>}
          {matches.map((c) => (
            <option key={c.href} value={pageKey(c.href)}>
              {catalogLabel(c)}
            </option>
          ))}
        </select>
        <a className="btn" href="#/huanuco">
          {huanucoLabel}
        </a>
        <a className="btn" href="#/architecture">
          Architecture
        </a>
        <button
          type="button"
          className="btn icon-only"
          aria-label={dark ? "Switch to white" : "Switch to black"}
          title={dark ? "Switch to white" : "Switch to black"}
          onClick={onToggleTheme}
        >
          <Icon name="contrast" />
        </button>
      </div>
    </header>
  );
}
