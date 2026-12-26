import { Component, ReactNode } from "react";

export default class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="map-error">
        3D map unavailable. You can still play by typing names.
      </p>
    ) : (
      this.props.children
    );
  }
}
