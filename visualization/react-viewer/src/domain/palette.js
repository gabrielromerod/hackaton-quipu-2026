// Data colours: distinct hues of similar weight for groups and sets. They mark data, never interface chrome.
export const CAT = ["#2a6fdb", "#e8590c", "#2f9e44", "#c2255c", "#7048e8", "#0c8599", "#d9a400", "#8f5b2e"];
export const DIM = "#c4c8c2"; // cords outside a set, or recorded as complete
export const PLACED = "#d9a400"; // attachment position interpolated or set by order

export const groupColor = (number) => CAT[(number - 1) % CAT.length];
