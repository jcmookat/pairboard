import { useRef, useState } from "react";
import { Stage, Layer, Rect, Line, Transformer } from "react-konva";
import type Konva from "konva";
import type { Shape } from "./types";
import { useBoardSocket } from "./useBoardSocket";

type Tool = "select" | "rectangle" | "pen";

const STROKE = "#1a1a1a";
const FILL = "#8ecae6";
const PEN_STROKE_WIDTH = 3;
// Minimum pixel distance between recorded points while drawing freeform
// lines — keeps the points array (and the network traffic for it) small
// without visibly affecting the line's shape.
const MIN_POINT_DISTANCE = 3;

function newRectangle(x: number, y: number): Shape {
  return {
    id: crypto.randomUUID(),
    type: "rectangle",
    x,
    y,
    width: 0,
    height: 0,
    fill: FILL,
    stroke: STROKE,
  };
}

function newFreeform(x: number, y: number): Shape {
  return {
    id: crypto.randomUUID(),
    type: "freeform",
    points: [x, y],
    stroke: STROKE,
    strokeWidth: PEN_STROKE_WIDTH,
  };
}

export default function Board() {
  const { shapes, connected, createShape, updateShape, deleteShape } = useBoardSocket();
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const draftId = useRef<string | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const draftPoints = useRef<number[]>([]);
  const transformerRef = useRef<Konva.Transformer | null>(null);

  function handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>) {
    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();

    if (tool === "rectangle" && pos) {
      const shape = newRectangle(pos.x, pos.y);
      draftId.current = shape.id;
      startPoint.current = pos;
      createShape(shape);
      return;
    }

    if (tool === "pen" && pos) {
      const shape = newFreeform(pos.x, pos.y);
      draftId.current = shape.id;
      draftPoints.current = [pos.x, pos.y];
      createShape(shape);
      return;
    }

    if (e.target === e.target.getStage()) setSelectedId(null);
  }

  function handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>) {
    if (!draftId.current) return;
    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;

    if (tool === "rectangle" && startPoint.current) {
      const { x: startX, y: startY } = startPoint.current;
      let width = Math.abs(pos.x - startX);
      let height = Math.abs(pos.y - startY);
      if (e.evt.shiftKey) {
        const side = Math.max(width, height);
        width = side;
        height = side;
      }
      updateShape(draftId.current, {
        x: pos.x < startX ? startX - width : startX,
        y: pos.y < startY ? startY - height : startY,
        width,
        height,
      });
      return;
    }

    if (tool === "pen") {
      const points = draftPoints.current;
      const lastX = points[points.length - 2];
      const lastY = points[points.length - 1];
      if (Math.hypot(pos.x - lastX, pos.y - lastY) < MIN_POINT_DISTANCE) return;
      points.push(pos.x, pos.y);
      updateShape(draftId.current, { points: [...points] });
    }
  }

  function handleMouseUp() {
    if (!draftId.current) return;
    if (tool === "rectangle") {
      setSelectedId(draftId.current);
      setTool("select");
    }
    draftId.current = null;
    startPoint.current = null;
    draftPoints.current = [];
  }

  function selectShape(id: string) {
    if (tool !== "select") return;
    setSelectedId(id);
  }

  function attachTransformer(node: Konva.Rect | null) {
    if (node && transformerRef.current) {
      transformerRef.current.nodes([node]);
      transformerRef.current.getLayer()?.batchDraw();
    }
  }

  const selected = selectedId ? shapes[selectedId] : null;

  return (
    <div className="board">
      <Toolbar
        tool={tool}
        setTool={setTool}
        connected={connected}
        onDelete={
          selected
            ? () => {
                deleteShape(selected.id);
                setSelectedId(null);
              }
            : undefined
        }
      />
      <Stage
        width={window.innerWidth}
        height={window.innerHeight}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <Layer>
          {Object.values(shapes).map((shape) => {
            if (shape.type === "rectangle") {
              return (
                <Rect
                  key={shape.id}
                  ref={(node) => {
                    if (shape.id === selectedId) attachTransformer(node);
                  }}
                  x={shape.x}
                  y={shape.y}
                  width={shape.width}
                  height={shape.height}
                  fill={shape.fill}
                  stroke={shape.stroke}
                  strokeWidth={2}
                  draggable={tool === "select"}
                  onClick={() => selectShape(shape.id)}
                  onTap={() => selectShape(shape.id)}
                  onDragEnd={(e) => updateShape(shape.id, { x: e.target.x(), y: e.target.y() })}
                  onTransformEnd={(e) => {
                    const node = e.target as Konva.Rect;
                    const scaleX = node.scaleX();
                    const scaleY = node.scaleY();
                    node.scaleX(1);
                    node.scaleY(1);
                    updateShape(shape.id, {
                      x: node.x(),
                      y: node.y(),
                      width: Math.max(5, node.width() * scaleX),
                      height: Math.max(5, node.height() * scaleY),
                    });
                  }}
                />
              );
            }

            return (
              <Line
                key={shape.id}
                points={shape.points}
                stroke={shape.stroke}
                strokeWidth={shape.strokeWidth}
                lineCap="round"
                lineJoin="round"
                tension={0.3}
                hitStrokeWidth={Math.max(12, shape.strokeWidth)}
                draggable={tool === "select"}
                onClick={() => selectShape(shape.id)}
                onTap={() => selectShape(shape.id)}
                onDragEnd={(e) => {
                  const node = e.target;
                  const dx = node.x();
                  const dy = node.y();
                  node.position({ x: 0, y: 0 });
                  updateShape(shape.id, {
                    points: shape.points.map((v, i) => (i % 2 === 0 ? v + dx : v + dy)),
                  });
                }}
              />
            );
          })}
          {selectedId && selected?.type === "rectangle" && (
            <Transformer
              ref={transformerRef}
              rotateEnabled={false}
              boundBoxFunc={(oldBox, newBox) =>
                newBox.width < 5 || newBox.height < 5 ? oldBox : newBox
              }
            />
          )}
        </Layer>
      </Stage>
    </div>
  );
}

function Toolbar({
  tool,
  setTool,
  connected,
  onDelete,
}: {
  tool: Tool;
  setTool: (tool: Tool) => void;
  connected: boolean;
  onDelete?: () => void;
}) {
  return (
    <div className="toolbar">
      <button className={tool === "select" ? "active" : ""} onClick={() => setTool("select")}>
        Select
      </button>
      <button
        className={tool === "rectangle" ? "active" : ""}
        onClick={() => setTool("rectangle")}
      >
        Rectangle
      </button>
      <button className={tool === "pen" ? "active" : ""} onClick={() => setTool("pen")}>
        Pen
      </button>
      {onDelete && (
        <button onClick={onDelete} className="danger">
          Delete
        </button>
      )}
      <span className={`status ${connected ? "online" : "offline"}`}>
        {connected ? "Connected" : "Reconnecting…"}
      </span>
    </div>
  );
}
