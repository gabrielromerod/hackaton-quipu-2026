// The contracts between the interface and the outside world. The UI and the domain know these shapes, never the
// implementations: `adapters/http` serves QuipuApi, `adapters/three` serves SceneRenderer, `adapters/storage` serves ThemeStore.
// Tests can pass fakes with the same shape through the services context (ui/services.jsx).

/**
 * Where the analysis' results come from. Each call resolves with parsed JSON or rejects with an Error that says why.
 * @typedef {Object} QuipuApi
 * @property {(key: string) => Promise<QuipuRecord>} record   one quipu: layout, model_url, groups with similarity, catalog
 * @property {() => Promise<CatalogItem[]>} catalog           every record that can be opened
 * @property {() => Promise<Object>} huanuco                  the Huánuco comparison: reference group -> ranked catalog groups
 */

/**
 * @typedef {Object} QuipuRecord
 * @property {string} layout        "expanded" or "measured"
 * @property {string} model_url     the .glb to load
 * @property {Object[]} groups      catalog groups: number, source_group_id, member_ids, cord_ids, size, subs, total, metrics
 * @property {boolean} has_similarity
 */

/**
 * @typedef {Object} CatalogItem
 * @property {string} quipu_id
 * @property {string} okr_id
 * @property {string|null} alias
 * @property {string|null} provenance
 * @property {string} href
 */

/**
 * The 3D view of one quipu, driven by commands. It owns the canvas; the page owns everything else.
 * @typedef {Object} SceneRenderer
 * @property {(url: string, groups: Object[], opts?: {still?: boolean, bare?: boolean, expanded?: boolean}) => Promise<LoadedWorld>} load
 * @property {() => void} clear
 * @property {(mode: "recorded"|"vivid"|"inferred"|"sets") => void} setMode
 * @property {(sets: {ids: Set<string>, color: string}[], withAncestors?: boolean) => void} setSets
 * @property {(dim: boolean) => void} setDim
 * @property {(node: object|null, focus: Set<string>) => void} highlight
 * @property {(on: boolean) => void} setLabels
 * @property {(groupNumber: number|null) => void} setSelectedGroup
 * @property {(groups: {number: number, member_ids: string[]}[]) => void} defineGroups   boxes for a model loaded without groups
 * @property {(node: object|null, knotIndex: number|null) => void} markKnot
 * @property {() => void} play
 * @property {() => void} pause
 * @property {(count: number) => void} seek
 * @property {() => void} reset
 * @property {() => void} showAll
 * @property {() => void} stepForward
 * @property {() => void} stepBack
 * @property {(speed: number) => void} setSpeed
 * @property {() => void} fit
 * @property {() => void} front
 * @property {() => void} oblique
 * @property {(cordIds: string[]) => void} fitCords
 * @property {(node: object) => void} focusNode
 * @property {(factor: number) => void} zoom
 * @property {(dx: number, dy: number) => void} pan
 * @property {() => void} wave
 * @property {(dark: boolean) => void} setTheme
 * @property {(right: number, top: number, bottom: number) => void} setInset   screen area covered by the interface
 * @property {() => void} dispose
 */

/**
 * @typedef {Object} LoadedWorld
 * @property {object[]} nodes
 * @property {object} primary
 * @property {Map<string, object>} byId
 * @property {{id: string, node: object}[]} steps   reading order, primary cord first
 * @property {number} aspect   width over height of the whole model
 */

/**
 * @typedef {Object} ThemeStore
 * @property {() => "light"|"dark"} get
 * @property {(theme: "light"|"dark") => void} set
 */

export {};
