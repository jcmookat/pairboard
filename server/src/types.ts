export type Rectangle = {
  id: string;
  type: "rectangle";
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
};

export type Freeform = {
  id: string;
  type: "freeform";
  points: number[];
  stroke: string;
  strokeWidth: number;
};

export type Ellipse = {
  id: string;
  type: "ellipse";
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  fill: string;
  stroke: string;
};

export type TextShape = {
  id: string;
  type: "text";
  x: number;
  y: number;
  text: string;
  fontSize: number;
  fill: string;
};

export type Shape = Rectangle | Freeform | Ellipse | TextShape;

// Shape is a discriminated union, so Partial<Shape> would only allow the
// keys common to every variant. Patches are untagged merges applied by id,
// so we widen to the union of each variant's partial shape instead.
export type ShapePatch = Partial<Rectangle> & Partial<Freeform> & Partial<Ellipse> & Partial<TextShape>;

export type ClientMessage =
  | { type: "shape:create"; shape: Shape }
  | { type: "shape:update"; id: string; patch: ShapePatch }
  | { type: "shape:delete"; id: string };

export type ServerMessage =
  | { type: "sync"; shapes: Shape[] }
  | { type: "shape:create"; shape: Shape }
  | { type: "shape:update"; id: string; patch: ShapePatch }
  | { type: "shape:delete"; id: string };
