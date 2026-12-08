import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Play, Pause, Maximize2 } from 'lucide-react';

export type VowlNodeKind =
  | 'classLocal'
  | 'classCore'
  | 'classEquivalent'
  | 'datatype'
  | 'thing'
  | 'individualCenter'
  | 'individualSat';

export type VowlEdgeKind =
  | 'subClassOf'
  | 'objectProperty'
  | 'objectPropertyCore'
  | 'datatypeProperty'
  | 'disjointWith'
  | 'inferred';

export interface VowlNode {
  id: string;
  label: string;
  sublabel?: string;
  kind: VowlNodeKind;
  uri: string;
  comment?: string;
  imageUrl?: string;
  instances?: number;
  individualUris?: string[];
  explanation?: string;
  radius: number;
}

export interface VowlEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: VowlEdgeKind;
  uri?: string;
  comment?: string;
}

interface SimNode extends VowlNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
}

interface Props {
  nodes: VowlNode[];
  edges: VowlEdge[];
  selectedId: string | null;
  onSelectNode: (node: VowlNode | null) => void;
  onSelectEdge: (edge: VowlEdge | null) => void;
}

const VIEW_W = 680;
const VIEW_H = 540;

function wrapLabel(text: string, maxChars = 13): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
      if (lines.length === 2) break;
    }
  }
  if (cur && lines.length < 3) lines.push(cur);
  return lines;
}

export const WebVowlCanvas: React.FC<Props> = ({
  nodes,
  edges,
  selectedId,
  onSelectNode,
  onSelectEdge,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const simRef = useRef<SimNode[]>([]);
  const [, setTick] = useState(0);
  const [physicsOn, setPhysicsOn] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [expanded, setExpanded] = useState(false);

  const draggingNodeRef = useRef<string | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number } | null>(null);
  const movedRef = useRef(false);
  const energyRef = useRef(1.0);

  // Initialize node positions in concentric VOWL-like rings when graph changes
  const graphSignature = useMemo(
    () => `${nodes.map((n) => n.id).join(',')}|${edges.map((e) => e.id).join(',')}`,
    [nodes, edges]
  );

  useEffect(() => {
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2;
    const total = Math.max(nodes.length, 1);

    simRef.current = nodes.map((n, idx) => {
      if (n.kind === 'individualCenter' || (idx === 0 && n.label === 'Animal')) {
        return { ...n, x: cx, y: cy, vx: 0, vy: 0 };
      }
      const ring = n.kind === 'datatype' ? 235 : n.kind === 'classCore' ? 125 : 190;
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      return {
        ...n,
        x: cx + Math.cos(angle) * ring + ((idx % 3) - 1) * 14,
        y: cy + Math.sin(angle) * (ring * 0.82) + ((idx % 2) - 0.5) * 14,
        vx: 0,
        vy: 0,
      };
    });
    energyRef.current = 1.0;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTick((t) => t + 1);
  }, [graphSignature, nodes]);

  // Force-directed layout animation loop
  useEffect(() => {
    if (!physicsOn) return;
    let rafId = 0;

    const step = () => {
      const list = simRef.current;
      if (list.length === 0) return;

      // Stop simulating once settled unless user is actively dragging
      if (energyRef.current < 0.015 && !draggingNodeRef.current) {
        return;
      }

      const idMap = new Map<string, SimNode>();
      for (const n of list) idMap.set(n.id, n);

      const cx = VIEW_W / 2;
      const cy = VIEW_H / 2;

      // Repulsion between all node pairs (stronger for larger circles)
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const dx = b.x - a.x || 0.5;
          const dy = b.y - a.y || 0.5;
          const dist = Math.hypot(dx, dy) || 1;
          const minDist = a.radius + b.radius + 54;
          const repulse = 6200 / (dist * dist);
          const overlapPush = dist < minDist ? (minDist - dist) * 0.16 : 0;
          const force = repulse + overlapPush;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;

          if (!a.pinned) {
            a.vx -= fx;
            a.vy -= fy;
          }
          if (!b.pinned) {
            b.vx += fx;
            b.vy += fy;
          }
        }
      }

      // Spring attraction along edges
      for (const e of edges) {
        const a = idMap.get(e.source);
        const b = idMap.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const idealLen =
          e.kind === 'datatypeProperty'
            ? 125
            : e.kind === 'disjointWith'
            ? 145
            : e.kind === 'subClassOf'
            ? 135
            : 165;
        const k = e.kind === 'disjointWith' ? 0.015 : 0.032;
        const delta = (dist - idealLen) * k;
        const fx = (dx / dist) * delta;
        const fy = (dy / dist) * delta;

        if (!a.pinned) {
          a.vx += fx;
          a.vy += fy;
        }
        if (!b.pinned) {
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      // Gentle gravity toward center + velocity damping
      let totalMove = 0;
      for (const n of list) {
        if (n.pinned) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        const grav = n.kind === 'individualCenter' ? 0.06 : 0.008;
        n.vx += (cx - n.x) * grav;
        n.vy += (cy - n.y) * grav;

        n.vx *= 0.8;
        n.vy *= 0.8;

        // Clamp max step
        const speed = Math.hypot(n.vx, n.vy);
        if (speed > 14) {
          n.vx = (n.vx / speed) * 14;
          n.vy = (n.vy / speed) * 14;
        }

        n.x += n.vx;
        n.y += n.vy;

        // Keep gently inside reasonable bounds
        n.x = Math.max(-220, Math.min(VIEW_W + 220, n.x));
        n.y = Math.max(-180, Math.min(VIEW_H + 180, n.y));
        totalMove += speed;
      }

      energyRef.current = draggingNodeRef.current ? 0.5 : totalMove / Math.max(list.length, 1);
      setTick((t) => (t + 1) % 100000);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [physicsOn, edges, graphSignature]);

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * VIEW_W;
    const sy = ((clientY - rect.top) / rect.height) * VIEW_H;
    return {
      x: (sx - VIEW_W / 2 - pan.x) / zoom + VIEW_W / 2,
      y: (sy - VIEW_H / 2 - pan.y) / zoom + VIEW_H / 2,
    };
  };

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    draggingNodeRef.current = nodeId;
    movedRef.current = false;
    const target = simRef.current.find((n) => n.id === nodeId);
    if (target) target.pinned = true;
    energyRef.current = 0.6;
  };

  const handleSvgPointerDown = (e: React.PointerEvent) => {
    movedRef.current = false;
    panningRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    if (draggingNodeRef.current) {
      movedRef.current = true;
      const pt = clientToSvg(e.clientX, e.clientY);
      const target = simRef.current.find((n) => n.id === draggingNodeRef.current);
      if (target) {
        target.x = pt.x;
        target.y = pt.y;
        setTick((t) => (t + 1) % 100000);
      }
      return;
    }
    if (panningRef.current) {
      const dx = e.clientX - panningRef.current.startX;
      const dy = e.clientY - panningRef.current.startY;
      if (Math.hypot(dx, dy) > 4) movedRef.current = true;
      const svg = svgRef.current;
      const scaleX = svg ? VIEW_W / svg.getBoundingClientRect().width : 1;
      setPan({
        x: panningRef.current.origPanX + dx * scaleX,
        y: panningRef.current.origPanY + dy * scaleX,
      });
    }
  };

  const handlePointerUp = () => {
    if (draggingNodeRef.current) {
      const target = simRef.current.find((n) => n.id === draggingNodeRef.current);
      if (target) target.pinned = false;
      draggingNodeRef.current = null;
    }
    panningRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.max(0.45, Math.min(2.2, z * factor)));
  };

  const simNodes = simRef.current;
  const nodeMap = new Map<string, SimNode>();
  for (const n of simNodes) nodeMap.set(n.id, n);

  // Pair index for curving parallel edges cleanly
  const pairCounts = new Map<string, number>();
  const edgeIndexInPair = new Map<string, number>();
  for (const e of edges) {
    const key = [e.source, e.target].sort().join('__');
    const c = pairCounts.get(key) || 0;
    edgeIndexInPair.set(e.id, c);
    pairCounts.set(key, c + 1);
  }

  return (
    <div style={{ position: 'relative' }}>
      {/* VOWL Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          marginBottom: 8,
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
          🖐️ Arrastra cualquier círculo o el fondo
        </span>
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 8px' }}
            onClick={() => {
              setPhysicsOn((p) => !p);
              energyRef.current = 0.8;
            }}
            title={physicsOn ? 'Pausar física' : 'Reanudar física'}
          >
            {physicsOn ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 8px' }}
            onClick={() => setZoom((z) => Math.min(2.2, z * 1.18))}
            aria-label="Acercar"
          >
            <ZoomIn size={13} />
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 8px' }}
            onClick={() => setZoom((z) => Math.max(0.45, z / 1.18))}
            aria-label="Alejar"
          >
            <ZoomOut size={13} />
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 8px' }}
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              energyRef.current = 0.9;
            }}
            aria-label="Restablecer vista"
          >
            <RotateCcw size={13} />
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 8px' }}
            onClick={() => setExpanded((ex) => !ex)}
            title={expanded ? 'Tamaño normal' : 'Ampliar lienzo'}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      {/* VOWL SVG Canvas */}
      <div
        style={{
          background: '#ffffff',
          border: '2px solid #cbd5e1',
          borderRadius: 16,
          overflow: 'hidden',
          touchAction: 'none',
          height: expanded ? 520 : 390,
          boxShadow: 'inset 0 2px 10px rgba(15, 23, 42, 0.05)',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          style={{ width: '100%', height: '100%', display: 'block', cursor: 'grab' }}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          onClick={() => {
            if (!movedRef.current) {
              onSelectNode(null);
              onSelectEdge(null);
            }
          }}
        >
          <defs>
            {/* Subtle VOWL dot grid */}
            <pattern id="vowl-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="1" fill="#e2e8f0" />
            </pattern>
            {/* Solid dark VOWL arrowhead */}
            <marker id="vowl-arrow" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 1 1 L 11 6 L 1 11 z" fill="#334155" />
            </marker>
            {/* Hollow white VOWL SubClassOf arrowhead */}
            <marker id="vowl-subclass" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="9" markerHeight="9" orient="auto">
              <path d="M 1 2 L 13 7 L 1 12 z" fill="#ffffff" stroke="#334155" strokeWidth="1.6" />
            </marker>
            {/* Violet inferred arrowhead */}
            <marker id="vowl-inferred" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 1 1 L 11 6 L 1 11 z" fill="#7c3aed" />
            </marker>
          </defs>

          <rect width={VIEW_W} height={VIEW_H} fill="url(#vowl-grid)" />

          <g
            transform={`translate(${VIEW_W / 2 + pan.x}, ${VIEW_H / 2 + pan.y}) scale(${zoom}) translate(${-VIEW_W / 2}, ${-VIEW_H / 2})`}
          >
            {/* EDGES */}
            {edges.map((edge) => {
              const s = nodeMap.get(edge.source);
              const t = nodeMap.get(edge.target);
              if (!s || !t) return null;

              const dx = t.x - s.x;
              const dy = t.y - s.y;
              const dist = Math.hypot(dx, dy) || 1;
              const ux = dx / dist;
              const uy = dy / dist;

              const startPad = s.kind === 'datatype' ? 30 : s.radius + 2;
              const endPad = t.kind === 'datatype' ? 34 : t.radius + 5;
              const x1 = s.x + ux * startPad;
              const y1 = s.y + uy * startPad;
              const x2 = t.x - ux * endPad;
              const y2 = t.y - uy * endPad;

              // Curve offset if multiple edges connect the same pair
              const key = [edge.source, edge.target].sort().join('__');
              const count = pairCounts.get(key) || 1;
              const idx = edgeIndexInPair.get(edge.id) || 0;
              const curveOffset = count > 1 ? (idx - (count - 1) / 2) * 34 : 0;
              const nx = -uy;
              const ny = ux;
              const cx = (x1 + x2) / 2 + nx * curveOffset;
              const cy = (y1 + y2) / 2 + ny * curveOffset;
              const labelX = (x1 + 2 * cx + x2) / 4;
              const labelY = (y1 + 2 * cy + y2) / 4;

              const isSelected = selectedId === edge.id;
              const isSub = edge.kind === 'subClassOf';
              const isDisj = edge.kind === 'disjointWith';
              const isDt = edge.kind === 'datatypeProperty';
              const isInf = edge.kind === 'inferred';
              const isCoreObj = edge.kind === 'objectPropertyCore';

              const strokeColor = isSelected
                ? '#f59e0b'
                : isInf
                ? '#7c3aed'
                : isDisj
                ? '#64748b'
                : '#334155';

              const markerEnd = isDisj
                ? undefined
                : isSub
                ? 'url(#vowl-subclass)'
                : isInf
                ? 'url(#vowl-inferred)'
                : 'url(#vowl-arrow)';

              const shortLbl = edge.label.length > 16 ? `${edge.label.slice(0, 15)}…` : edge.label;
              const boxW = Math.max(54, shortLbl.length * 5.6 + 12);

              return (
                <g
                  key={edge.id}
                  style={{ cursor: 'pointer' }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelectNode(null);
                    onSelectEdge(edge);
                  }}
                >
                  <path
                    d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 3 : isInf ? 2.1 : 1.7}
                    strokeDasharray={isSub || isDisj ? '4 4' : isInf ? '6 3' : undefined}
                    markerEnd={markerEnd}
                  />

                  {/* Classic VOWL Disjoint ⊥ Double-Circle Badge */}
                  {isDisj ? (
                    <g transform={`translate(${labelX}, ${labelY})`}>
                      <circle r="13" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
                      <circle cx="-3.5" cy="0" r="4.5" fill="none" stroke="#334155" strokeWidth="1.2" />
                      <circle cx="3.5" cy="0" r="4.5" fill="none" stroke="#334155" strokeWidth="1.2" />
                      <text y="3.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#e11d48">
                        ⊥
                      </text>
                    </g>
                  ) : (
                    /* VOWL Property Rectangular Label Pill */
                    <g transform={`translate(${labelX}, ${labelY})`}>
                      <rect
                        x={-boxW / 2}
                        y={-9.5}
                        width={boxW}
                        height={19}
                        rx={isSub ? 4 : 3}
                        fill={
                          isSub
                            ? '#ffffff'
                            : isDt
                            ? '#99cc66'
                            : isInf
                            ? '#ede9fe'
                            : isCoreObj
                            ? '#3366cc'
                            : '#aaccff'
                        }
                        stroke={
                          isSelected
                            ? '#f59e0b'
                            : isSub
                            ? '#475569'
                            : isInf
                            ? '#7c3aed'
                            : '#1e293b'
                        }
                        strokeWidth={isSelected ? 2 : 1}
                        strokeDasharray={isSub ? '3 2' : undefined}
                      />
                      <text
                        y="3.2"
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill={isCoreObj ? '#ffffff' : isInf ? '#5b21b6' : '#0f172a'}
                      >
                        {shortLbl}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* NODES */}
            {simNodes.map((node) => {
              const isSelected = selectedId === node.id;
              const lines = wrapLabel(node.label, node.kind === 'datatype' ? 14 : 12);

              // Classic VOWL Datatype Yellow Rectangle
              if (node.kind === 'datatype') {
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(ev) => handleNodePointerDown(ev, node.id)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (!movedRef.current) {
                        onSelectEdge(null);
                        onSelectNode(node);
                      }
                    }}
                  >
                    <rect
                      x={-38}
                      y={-14}
                      width={76}
                      height={28}
                      rx={3}
                      fill="#ffcc33"
                      stroke={isSelected ? '#e11d48' : '#78350f'}
                      strokeWidth={isSelected ? 3 : 1.6}
                    />
                    <text
                      y="3.5"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill="#1e293b"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              }

              // Circular VOWL Class / Equivalent / External / Individual Nodes
              const palette =
                node.kind === 'classCore'
                  ? { fill: '#3366cc', stroke: '#1e3a8a', text: '#ffffff' }
                  : node.kind === 'classEquivalent'
                  ? { fill: '#ddd6fe', stroke: '#6d28d9', text: '#3b0764' }
                  : node.kind === 'thing'
                  ? { fill: '#f8fafc', stroke: '#64748b', text: '#334155' }
                  : node.kind === 'individualCenter'
                  ? { fill: '#16a34a', stroke: '#14532d', text: '#ffffff' }
                  : node.kind === 'individualSat'
                  ? { fill: '#dcfce7', stroke: '#15803d', text: '#14532d' }
                  : { fill: '#aaccff', stroke: '#1e3a8a', text: '#0f172a' };

              const r = node.radius;
              const lineHeight = 11.5;
              const startY = -((lines.length - 1) * lineHeight) / 2 + (node.instances ? -3 : 3);

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  style={{ cursor: 'grab' }}
                  onPointerDown={(ev) => handleNodePointerDown(ev, node.id)}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (!movedRef.current) {
                      onSelectEdge(null);
                      onSelectNode(node);
                    }
                  }}
                >
                  {/* Selection halo */}
                  {isSelected && (
                    <circle r={r + 5} fill="none" stroke="#f59e0b" strokeWidth="3.5" />
                  )}

                  {/* Main VOWL Circle */}
                  {node.imageUrl ? (
                    <>
                      <defs>
                        <clipPath id={`clip_${node.id.replace(/[^a-zA-Z0-9_]/g, '_')}`}>
                          <circle r={r - 2} cx="0" cy="0" />
                        </clipPath>
                      </defs>
                      <circle r={r} fill="#ffffff" stroke={palette.stroke} strokeWidth={3} />
                      <image
                        href={node.imageUrl}
                        x={-(r - 2)}
                        y={-(r - 2)}
                        width={(r - 2) * 2}
                        height={(r - 2) * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#clip_${node.id.replace(/[^a-zA-Z0-9_]/g, '_')})`}
                      />
                      <g transform={`translate(0, ${r + 10})`}>
                        <rect
                          x={-Math.max(44, Math.min(72, node.label.length * 3.4))}
                          y="-8"
                          width={Math.max(88, Math.min(144, node.label.length * 6.8))}
                          height="16"
                          rx="8"
                          fill="#14532d"
                          stroke="#ffffff"
                          strokeWidth="1.2"
                        />
                        <text y="3" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#ffffff">
                          {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                        </text>
                      </g>
                    </>
                  ) : (
                    <>
                      <circle
                        r={r}
                        fill={palette.fill}
                        stroke={palette.stroke}
                        strokeWidth={node.kind === 'individualCenter' ? 3 : 2}
                        strokeDasharray={node.kind === 'thing' ? '5 3' : undefined}
                      />

                      {/* Classic VOWL Double Ring for owl:equivalentClass */}
                      {node.kind === 'classEquivalent' && (
                        <circle
                          r={r - 4.5}
                          fill="none"
                          stroke="#6d28d9"
                          strokeWidth="1.5"
                        />
                      )}

                      {/* Label lines */}
                      {lines.map((ln, idx) => (
                        <text
                          key={idx}
                          y={startY + idx * lineHeight}
                          textAnchor="middle"
                          fontSize={r >= 38 ? '10.2' : '9.3'}
                          fontWeight="800"
                          fill={palette.text}
                        >
                          {ln}
                        </text>
                      ))}

                      {/* Instance count pill (classic VOWL bottom number) */}
                      {typeof node.instances === 'number' && node.instances > 0 && (
                        <g transform={`translate(0, ${r - 11})`}>
                          <rect x="-11" y="-6.5" width="22" height="13" rx="6.5" fill="rgba(255,255,255,0.88)" />
                          <text y="3" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1e293b">
                            {node.instances}
                          </text>
                        </g>
                      )}
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Classic VOWL 2.0 Visual Legend */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          marginTop: 9,
          fontSize: '0.69rem',
          alignItems: 'center',
        }}
      >
        <span className="badge" style={{ background: '#aaccff', color: '#0f172a', border: '1px solid #1e3a8a' }}>
          ● Clase Local
        </span>
        <span className="badge" style={{ background: '#3366cc', color: '#ffffff' }}>
          ● Clase Core
        </span>
        <span className="badge" style={{ background: '#ddd6fe', color: '#3b0764', border: '2px double #6d28d9' }}>
          ◎ Equivalente
        </span>
        <span className="badge" style={{ background: '#ffcc33', color: '#78350f', borderRadius: 4 }}>
          ■ Datatype XSD
        </span>
        <span className="badge" style={{ background: '#99cc66', color: '#14532d', borderRadius: 4 }}>
          ▬ DataProp
        </span>
        <span className="badge" style={{ background: '#ffffff', color: '#334155', border: '1px dashed #475569' }}>
          ┄▷ Subclass of
        </span>
        <span className="badge" style={{ background: '#fff1f2', color: '#be123c', border: '1px solid #fda4af' }}>
          ⊥ Disjuntas
        </span>
      </div>
    </div>
  );
};
