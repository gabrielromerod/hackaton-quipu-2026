import { useEffect, useState } from "react";

// Load a record's model into the scene. `world` is what the page may read (cords, reading order); `status` is the message
// shown over the stage while there is nothing to see. Arriving at a group skips the replay: the whole quipu appears at
// once and the group is shown; otherwise the quipu draws itself from the primary cord.
export function useWorld(scene, { data, error, atGroup }) {
  const [model, setModel] = useState(null);
  const [status, setStatus] = useState("Loading the 3D model…");

  useEffect(() => {
    if (!scene) return undefined;
    if (!data) {
      scene.clear();
      setModel(null);
      setStatus(error ? `The record could not be read: ${error}` : "Loading the 3D model…");
      return undefined;
    }
    let current = true;
    const url = data.model_url.startsWith("/") ? data.model_url : `/${data.model_url}`;
    scene
      .load(url, data.groups, { still: atGroup, expanded: data.layout === "expanded" })
      .then((loaded) => {
        if (!current) return;
        setModel({ data, world: loaded });
        setStatus(null);
        if (atGroup) return scene.showAll();
        scene.seek(1);
        return scene.play();
      })
      .catch((e) => current && e.message !== "disposed" && setStatus(`The model could not be read: ${e.message}`));
    return () => {
      current = false;
    };
  }, [scene, data, error]); // atGroup only matters at load time

  // During a route change the previous model may still be present while the record's groups are already cleared.
  return { world: model && model.data === data ? model.world : null, status };
}
