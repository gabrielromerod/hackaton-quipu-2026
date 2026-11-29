import Icon from "../common/Icon.jsx";

// Zoom buttons and a cross of arrows that move the camera, for pointers that have no wheel or no right button.
export default function NavPad({ scene }) {
  const move = (name, label, dx, dy) => (
    <button
      type="button"
      className={`btn icon-only np-${name}`}
      aria-label={`Move ${label}`}
      onClick={() => scene?.pan(dx, dy)}
    >
      <Icon name={name} />
    </button>
  );
  return (
    <div className="hud-nav">
      <div className="seg vertical" role="group" aria-label="Zoom">
        <button type="button" className="btn icon-only" aria-label="Zoom in" onClick={() => scene?.zoom(0.8)}>
          <Icon name="plus" />
        </button>
        <button type="button" className="btn icon-only" aria-label="Zoom out" onClick={() => scene?.zoom(1.25)}>
          <Icon name="minus" />
        </button>
      </div>
      <div className="nav-pad" role="group" aria-label="Move the camera up, down, left, right">
        {move("up", "up", 0, 1)}
        {move("left", "left", -1, 0)}
        {move("right", "right", 1, 0)}
        {move("down", "down", 0, -1)}
      </div>
    </div>
  );
}
