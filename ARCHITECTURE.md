# Flam - Technical Architecture

## 🏗️ Project Structure

```
flam/
├── client/
│   ├── index.html          # Main HTML entry point
│   ├── style.css          # Application styles
│   ├── canvas.js          # Canvas drawing logic
│   ├── websocket.js       # WebSocket client implementation
│   └── main.js           # Application initialization
├── server/
│   ├── server.js         # Express + WebSocket server
│   ├── rooms.js          # Room management logic
│   └── drawing-state.js  # Canvas state management
```

## 📊 Data Flow Diagram

```
User Input → Canvas Event → Local Drawing → WebSocket →
    Server → Room Manager → Drawing State → Broadcast →
    Other Clients → WebSocket → Local Canvas Update
```

## 🔄 WebSocket Protocol

### Message Types

1. Drawing Events
```javascript
{
    type: 'draw',
    path: {
        tool: 'brush|eraser',
        color: '#RRGGBB',
        width: number,
        points: [{x, y}]
    },
    userId: string,
    timestamp: number
}
```

2. Cursor Updates
```javascript
{
    type: 'cursor',
    position: {x, y},
    userId: string,
    timestamp: number
}
```

3. History Operations
```javascript
{
    type: 'undo|redo',
    userId: string,
    timestamp: number
}
```

4. Room Events
```javascript
{
    type: 'join|leave',
    userId: string,
    roomId: string
}
```

## ↩️ Undo/Redo Strategy

### State Management
- Complete paths are stored, not individual points
- Each path contains tool, color, width, and points
- Separate history stacks for undo/redo
- Operations are synchronized across all clients

### Implementation
1. Local Changes:
   - Store complete path on mouseup
   - Push to history stack
   - Clear redo stack
   - Broadcast to other clients

2. Remote Changes:
   - Receive operation from server
   - Update local history stacks
   - Redraw entire canvas
   - Maintain consistency across clients

## 🚀 Performance Optimizations

### Canvas Operations
1. Path Batching
   - Collect points during mouse move
   - Single draw operation per frame
   - Use requestAnimationFrame for smooth rendering

2. Layer Management
   - Single canvas for drawing
   - Separate overlay for cursors
   - Minimize full canvas redraws

3. State Management
   - Limit history size (1000 operations)
   - Prune old operations periodically
   - Optimize state transfer for new users

### Network Optimization
1. Message Batching
   - Throttle cursor updates
   - Batch drawing points
   - Compress long paths

2. Connection Management
   - Automatic reconnection
   - State synchronization on reconnect
   - Heartbeat monitoring

## 🔄 Conflict Resolution

### Drawing Conflicts
1. Last-Write-Wins
   - Each operation has a timestamp
   - Later operations take precedence
   - Server maintains operation order

2. Cursor Collisions
   - Each user has unique color
   - Cursor positions updated in real-time
   - Visual feedback for nearby users

### History Conflicts
1. Global Undo/Redo
   - Server maintains master history
   - Operations are synchronized
   - All clients stay in sync

2. Edge Cases
   - Handle disconnected clients
   - Resolve concurrent modifications
   - Maintain operation order

## 🔒 Error Handling

### Client-side
1. Connection Issues
   - Automatic reconnection
   - Operation queueing
   - State resynchronization

2. Drawing Errors
   - Validate input data
   - Handle edge cases
   - Provide user feedback

### Server-side
1. Message Validation
   - Schema validation
   - Type checking
   - Error responses

2. State Management
   - Periodic cleanup
   - Memory monitoring
   - Error recovery

## 📈 Scalability Considerations

### Current Limitations
- Single server instance
- In-memory state
- No persistence
- Room size limits

### Potential Improvements
1. Horizontal Scaling
   - Redis for state management
   - Load balancing
   - Room sharding

2. Persistence
   - Database integration
   - State snapshots
   - Operation logging

3. Performance
   - WebGL rendering
   - Worker threads
   - Message compression

## 🧪 Testing Strategy

### Unit Tests
- Canvas operations
- WebSocket protocol
- State management
- Room operations

### Integration Tests
- Multi-user scenarios
- Network conditions
- Error scenarios
- Performance metrics

### Load Tests
- Concurrent users
- Operation throughput
- Memory usage
- Network bandwidth