import { useEffect, useState } from "react";
import { parseSets } from "../../domain/sets.js";

const EMPTY = { sets: [], unknown: [] };

// The similarity-sets editor: the text, how to read it, and applying it to the scene (which switches the colour mode on).
export function useSets(scene, world, { mode, setMode }) {
  const [text, setText] = useState("");
  const [withAncestors, setWithAncestors] = useState(true);
  const [info, setInfo] = useState(EMPTY);

  useEffect(() => {
    setInfo(EMPTY); // sets belong to one record
    setMode((m) => (m === "sets" ? "recorded" : m));
  }, [world, setMode]);

  useEffect(() => {
    if (mode === "sets") scene?.setSets(info.sets, withAncestors);
  }, [scene, mode, info, withAncestors]);

  const apply = () => {
    if (!world) return;
    const cords = world.nodes.map((n) => ({ cord_id: n.userData.cord_id, label: n.userData.label }));
    const parsed = parseSets(text, cords);
    setInfo(parsed);
    if (parsed.sets.length) setMode("sets");
  };

  return { text, setText, withAncestors, setWithAncestors, info, apply };
}
