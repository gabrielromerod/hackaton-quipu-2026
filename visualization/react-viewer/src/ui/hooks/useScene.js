import { useEffect, useState } from "react";
import { useServices } from "../services.jsx";

// Create the SceneRenderer on a canvas for as long as the page lives. `handlers` is a ref to the latest callbacks
// ({ pick, pickGroup, hover, hoverMove, transport }), so the scene never holds stale closures.
export function useScene(canvasRef, handlers) {
  const { createScene } = useServices();
  const [scene, setScene] = useState(null);
  useEffect(() => {
    const call =
      (name) =>
      (...args) =>
        handlers.current[name]?.(...args);
    const created = createScene(canvasRef.current, {
      pick: call("pick"),
      pickGroup: call("pickGroup"),
      hover: call("hover"),
      hoverMove: call("hoverMove"),
      transport: call("transport"),
    });
    setScene(created);
    return () => created.dispose();
  }, [createScene, canvasRef, handlers]);
  return scene;
}
