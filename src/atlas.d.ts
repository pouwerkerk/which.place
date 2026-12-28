// Type the atlases by hand. Inferring them from megabytes of JSON is slow.
declare module "world-atlas/countries-50m.json" {
  const topology: import("topojson-specification").Topology;
  export default topology;
}
declare module "us-atlas/states-10m.json" {
  const topology: import("topojson-specification").Topology;
  export default topology;
}
