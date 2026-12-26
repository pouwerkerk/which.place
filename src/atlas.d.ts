declare module "*.json?json" {
  const topology: import("topojson-specification").Topology;
  export default topology;
}
