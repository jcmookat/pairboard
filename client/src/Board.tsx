import { useRef, useState } from "react";
import { Stage, Layer, Rect, Ellipse, Line, Text, Transformer } from "react-konva";
import type Konva from "konva";
import type { Shape } from "./types";
import { useBoardSocket } from "./useBoardSocket";

type Tool = "select" | "rectangle" | "ellipse" | "pen" | "text";

const STROKE = "#1a1a1a";
const FILL = "#8ecae6";
const PEN_STROKE_WIDTH = 3;
const TEXT_FONT_SIZE = 20;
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

function newEllipse(x: number, y: number): Shape {
  return {
    id: crypto.randomUUID(),
    type: "ellipse",
    x,
    y,
    radiusX: 0,
    radiusY: 0,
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

function newTextShape(x: number, y: number): Shape {
  return {
    id: crypto.randomUUID(),
    type: "text",
    x,
    y,
    text: "",
    fontSize: TEXT_FONT_SIZE,
    fill: STROKE,
  };
}

function boundingBox(
  start: { x: number; y: number },
  pos: { x: number; y: number },
  square: boolean,
) {
  let width = Math.abs(pos.x - start.x);
  let height = Math.abs(pos.y - start.y);
  if (square) {
    const side = Math.max(width, height);
    width = side;
    height = side;
  }
  return {
    x: pos.x < start.x ? start.x - width : start.x,
    y: pos.y < start.y ? start.y - height : start.y,
    width,
    height,
  };
}

export default function Board() {
  const { shapes, connected, createShape, updateShape, deleteShape } = useBoardSocket();
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const draftId = useRef<string | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const draftPoints = useRef<number[]>([]);
  const transformerRef = useRef<Konva.Transformer | null>(null);

  function handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>) {
    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;

    if (tool === "rectangle") {
      const shape = newRectangle(pos.x, pos.y);
      draftId.current = shape.id;
      startPoint.current = pos;
      createShape(shape);
      return;
    }

    if (tool === "ellipse") {
      const shape = newEllipse(pos.x, pos.y);
      draftId.current = shape.id;
      startPoint.current = pos;
      createShape(shape);
      return;
    }

    if (tool === "pen") {
      const shape = newFreeform(pos.x, pos.y);
      draftId.current = shape.id;
      draftPoints.current = [pos.x, pos.y];
      createShape(shape);
      return;
    }

    if (tool === "text") {
      const shape = newTextShape(pos.x, pos.y);
      createShape(shape);
      setEditingId(shape.id);
      return;
    }

    if (e.target === e.target.getStage()) setSelectedId(null);
  }

  function handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>) {
    if (!draftId.current) return;
    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;

    if ((tool === "rectangle" || tool === "ellipse") && startPoint.current) {
      const box = boundingBox(startPoint.current, pos, e.evt.shiftKey);
      if (tool === "rectangle") {
        updateShape(draftId.current, box);
      } else {
        updateShape(draftId.current, {
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
          radiusX: box.width / 2,
          radiusY: box.height / 2,
        });
      }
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
    if (tool === "rectangle" || tool === "ellipse") {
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

  function attachTransformer(node: Konva.Node | null) {
    if (node && transformerRef.current) {
      transformerRef.current.nodes([node]);
      transformerRef.current.getLayer()?.batchDraw();
    }
  }

  function commitTextEdit(id: string) {
    setEditingId(null);
    const shape = shapes[id];
    if (shape?.type === "text" && !shape.text.trim()) {
      deleteShape(id);
    }
  }

  const selected = selectedId ? shapes[selectedId] : null;
  const editingShape = editingId ? shapes[editingId] : null;
  const canTransform = selected?.type === "rectangle" || selected?.type === "ellipse";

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

            if (shape.type === "ellipse") {
              return (
                <Ellipse
                  key={shape.id}
                  ref={(node) => {
                    if (shape.id === selectedId) attachTransformer(node);
                  }}
                  x={shape.x}
                  y={shape.y}
                  radiusX={shape.radiusX}
                  radiusY={shape.radiusY}
                  fill={shape.fill}
                  stroke={shape.stroke}
                  strokeWidth={2}
                  draggable={tool === "select"}
                  onClick={() => selectShape(shape.id)}
                  onTap={() => selectShape(shape.id)}
                  onDragEnd={(e) => updateShape(shape.id, { x: e.target.x(), y: e.target.y() })}
                  onTransformEnd={(e) => {
                    const node = e.target as Konva.Ellipse;
                    const scaleX = node.scaleX();
                    const scaleY = node.scaleY();
                    node.scaleX(1);
                    node.scaleY(1);
                    updateShape(shape.id, {
                      x: node.x(),
                      y: node.y(),
                      radiusX: Math.max(5, node.radiusX() * scaleX),
                      radiusY: Math.max(5, node.radiusY() * scaleY),
                    });
                  }}
                />
              );
            }

            if (shape.type === "text") {
              if (shape.id === editingId) return null;
              return (
                <Text
                  key={shape.id}
                  x={shape.x}
                  y={shape.y}
                  text={shape.text}
                  fontSize={shape.fontSize}
                  fontFamily="system-ui, sans-serif"
                  fill={shape.fill}
                  draggable={tool === "select"}
                  onClick={() => selectShape(shape.id)}
                  onTap={() => selectShape(shape.id)}
                  onDblClick={() => setEditingId(shape.id)}
                  onDblTap={() => setEditingId(shape.id)}
                  onDragEnd={(e) => updateShape(shape.id, { x: e.target.x(), y: e.target.y() })}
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
          {selectedId && canTransform && (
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
      {editingShape?.type === "text" && (
        <textarea
          ref={(node) => {
            // Deferred instead of using autoFocus: the click that creates
            // this shape is still being resolved by the browser (mousedown
            // → mouseup → click) when this element mounts. Focusing
            // synchronously raced that sequence and lost — the browser's
            // own click handling would steal focus back a tick later,
            // firing blur before any typing happened. rAF runs after the
            // click settles.
            if (node) requestAnimationFrame(() => node.focus());
          }}
          className="text-editor"
          style={{
            left: editingShape.x,
            top: editingShape.y,
            fontSize: editingShape.fontSize,
            color: editingShape.fill,
          }}
          value={editingShape.text}
          onChange={(e) => updateShape(editingShape.id, { text: e.target.value })}
          onBlur={() => commitTextEdit(editingShape.id)}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur();
          }}
        />
      )}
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
      <button className={tool === "ellipse" ? "active" : ""} onClick={() => setTool("ellipse")}>
        Circle
      </button>
      <button className={tool === "pen" ? "active" : ""} onClick={() => setTool("pen")}>
        Pen
      </button>
      <button className={tool === "text" ? "active" : ""} onClick={() => setTool("text")}>
        Text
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
