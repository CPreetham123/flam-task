# 🏗️ Architecture Documentation

Complete technical documentation for the Collaborative Drawing Canvas application.

---

## Table of Contents
1. [System Overview](#system-overview)
2. [Data Flow Diagram](#data-flow-diagram)
3. [WebSocket Protocol](#websocket-protocol)
4. [Undo/Redo Strategy](#undoredo-strategy)
5. [Performance Decisions](#performance-decisions)
6. [Conflict Resolution](#conflict-resolution)

---

## System Overview

### High-Level Architecture
```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT (Browser)                         │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   Canvas     │  │  WebSocket   │  │      UI      │     │
│  │   Manager    │◄─┤   Manager    │  │   Controls   │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│         │                  │                  │             │
│         └──────────────────┴──────────────────┘             │
│                            │                                │
└────────────────────────────┼────────────────────────────────┘
                             │
                    WebSocket Connection
                    (Socket.io - Bidirectional)
                             │
┌────────────────────────────┼────────────────────────────────┐
│                            │                                │
│                    ┌───────▼────────┐                      │
│                    │  Socket.io     │                      │
│                    │    Server      │                      │
│                    └───────┬────────┘                      │
│                            │                                │
│              ┌─────────────┴──────────────┐                │
│              │                            │                │
│      ┌───────▼────────┐         ┌────────▼──────────┐    │
│      │  Room Manager  │         │ Operation History │    │
│      │  - Users       │         │ - Undo Stack      │    │
│      │  - Rooms       │         │ - Redo Stack      │    │
│      │  - Canvas State│         │ - Operations      │    │
│      └────────────────┘         └───────────────────┘    │
│                                                            │
│                     SERVER (Node.js)                      │
└────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

#### Client-Side

**CanvasManager** (`canvas.js`)
- Manages HTML5 Canvas element
- Handles mouse/touch drawing events
- Implements smooth path rendering with quadratic curves
- Buffers drawing events for network efficiency
- Tracks FPS for performance monitoring
- Provides local prediction for zero-lag drawing

**WebSocketManager** (`websocket.js`)
- Manages Socket.io connection
- Sends/receives drawing events
- Handles user presence (join/leave)
- Manages remote cursor visualization
- Implements latency measurement
- Coordinates undo/redo requests

**Main Controller** (`main.js`)
- Initializes application components
- Sets up UI event listeners
- Manages keyboard shortcuts
- Coordinates between Canvas and WebSocket managers

#### Server-Side

**Server** (`server.js`)
- Express HTTP server
- Socket.io WebSocket server
- User authentication (auto-generated names/colors)
- Event routing and broadcasting
- Connection management

**RoomManager** (`rooms.js`)
- Manages multiple drawing rooms
- Tracks users per room
- Coordinates canvas state
- Handles room lifecycle

**OperationHistory** (`operation-history.js`)
- Implements undo/redo stack
- Maintains operation timeline
- Manages history size limits
- Provides operation statistics

**DrawingState** (`drawing-state.js`)
- Stores canvas operations
- Manages state synchronization
- Provides state metadata

---

## Data Flow Diagram

### Drawing Event Flow
```
User Draws                  Server                    Other Users
──────────                 ──────                     ───────────

1. mousedown
   │
   ├─► startDrawing()
   │   ├─► Draw locally (immediate feedback)
   │   └─► emit('draw-start')
   │                          │
   │                          ├─► broadcast to room
   │                                        │
2. mousemove (continuous)                  └─► 'draw-start' event
   │                                              │
   ├─► draw()                                     └─► Remote user notified
   │   ├─► drawLine() locally
   │   └─► buffer points
   │       └─► (every 16ms or 10 points)
   │           └─► emit('drawing')
   │                          │
   │                          ├─► broadcast points
   │                                        │
3. mouseup                                  └─► 'drawing' event
   │                                              │
   ├─► stopDrawing()                              └─► drawRemoteStroke()
   │   ├─► flush buffer
   │   └─► emit('draw-end')
   │                          │
   │                          ├─► add to history
   │                          ├─► update canvas state
   │                          └─► broadcast complete path
   │                                        │
   │                                        └─► 'draw-end' event
   │                                              │
   │                                              └─► drawPath() (smooth)
```

### Undo/Redo Flow
```
User Action                 Server                    All Users
───────────                ──────                     ─────────

Ctrl+Z pressed
   │
   ├─► requestUndo()
   │   └─► emit('undo-operation')
   │                          │
   │                          ├─► operationHistory.undo()
   │                          │   └─► currentIndex--
   │                          │
   │                          ├─► rebuildCanvasState()
   │                          │   └─► get operations[0..index]
   │                          │
   │                          └─► broadcast('operation-undone')
   │                                        │
   │                                        └─► ALL users receive
   │                                              │
   │                                              └─► loadCanvasState()
   │                                                    └─► redraw canvas
```

---

## WebSocket Protocol

### Event Messages

#### Client → Server

**join-room**
```javascript
{
  roomId: 'default-room'
}
```

**draw-start**
```javascript
{
  roomId: 'default-room',
  tool: 'brush',        // 'brush' | 'eraser'
  color: '#FF0000',
  size: 5,
  point: { x: 100, y: 200 }
}
```

**drawing** (batched points)
```javascript
{
  roomId: 'default-room',
  tool: 'brush',
  color: '#FF0000',
  size: 5,
  points: [
    { x: 100, y: 200 },
    { x: 101, y: 201 },
    // ... up to 10 points
  ]
}
```

**draw-end** (complete path)
```javascript
{
  roomId: 'default-room',
  tool: 'brush',
  color: '#FF0000',
  size: 5,
  path: [
    { x: 100, y: 200 },
    { x: 101, y: 201 },
    // ... all points in stroke
  ]
}