import { FeatureCollection } from "geojson";
import { SupportedGeometry } from "../types";
import { Topology } from "topojson-specification";
import { feature as topoFeature } from "topojson-client";

const loadUsStates = async (): Promise<
  FeatureCollection<SupportedGeometry>
> => {
  const topoModule = await import("us-atlas/states-10m.json?json");
  const topology = topoModule.default as Topology;
  const collection = topoFeature(
    topology,
    (topology.objects as Record<string, unknown>)["states"] as any
  ) as unknown as FeatureCollection<SupportedGeometry>;

  return {
    type: "FeatureCollection",
    features: collection.features.map((item) => ({
      ...item,
      properties: {
        ...(item.properties ?? {}),
      },
    })),
  };
};

export default loadUsStates;
