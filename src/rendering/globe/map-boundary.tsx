import type { MapView } from "../../types";
import { Component, type ReactNode } from "react";

export default class MapBoundary extends Component<{
  children: ReactNode;
  view: MapView;
  changeView: (view: MapView) => void;
  onUnavailable: () => void;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onUnavailable();
  }
  render() {
    const globe = this.props.view === "globe";
    return this.state.failed ? (
      <p className="map-error">
        {globe ? "3D map" : "Flat map"} unavailable. You can still play by
        typing names.
        <button
          className="primary"
          onClick={() => this.props.changeView(globe ? "flat" : "globe")}
        >
          {globe ? "Use flat map" : "Use globe"}
        </button>
      </p>
    ) : (
      this.props.children
    );
  }
}
