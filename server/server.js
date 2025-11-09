/**
 * Express + Socket.io Server
 * Main server entry point handling WebSocket connections and HTTP requests
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const RoomManager = require('./rooms');

// Initialize Express and HTTP server
const app = express();
const server = http.createServer(app);

// Initialize Socket.io
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    },
    pingTimeout: 60000,
    pingInterval: 25000
});

// Initialize Room Manager
const roomManager = new RoomManager();

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '../client')));

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        rooms: roomManager.getRoomsCount(),
        users: roomManager.getTotalUsersCount(),
        timestamp: new Date().toISOString()
    });
});

// Main route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
});

// User colors for assignment
const USER_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
    '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2',
    '#F8B739', '#52B788', '#E63946', '#A8DADC'
];

let colorIndex = 0;

// Generate random user names
function generateUserName() {
    const adjectives = ['Happy', 'Creative', 'Swift', 'Bright', 'Cool', 'Smart', 'Bold', 'Calm', 'Eager', 'Fancy'];
    const nouns = ['Artist', 'Painter', 'Creator', 'Designer', 'Drawer', 'Sketcher', 'Maker', 'Builder', 'Crafter', 'Sculptor'];
    
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const noun = nouns[Math.floor(Math.random() * nouns.length)];
    const num = Math.floor(Math.random() * 1000);
    
    return `${adj} ${noun} ${num}`;
}

// Assign color to user
function assignUserColor() {
    const color = USER_COLORS[colorIndex % USER_COLORS.length];
    colorIndex++;
    return color;
}

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log(`📱 New client connected: ${socket.id}`);
    
    // Initialize user data
    const userId = uuidv4();
    const userName = generateUserName();
    const userColor = assignUserColor();
    
    socket.userId = userId;
    socket.userName = userName;
    socket.userColor = userColor;
    socket.currentRoom = null;
    
    // Send user initialization
    socket.emit('user-init', {
        userId,
        userName,
        userColor
    });
    
    // Join room
    socket.on('join-room', (data) => {
        const roomId = data.roomId || 'default-room';
        
        // Leave previous room if exists
        if (socket.currentRoom) {
            socket.leave(socket.currentRoom);
            roomManager.removeUser(socket.currentRoom, userId);
        }
        
        // Join new room
        socket.join(roomId);
        socket.currentRoom = roomId;
        
        // Add user to room
        roomManager.addUser(roomId, {
            userId,
            userName,
            userColor,
            socketId: socket.id
        });
        
        console.log(`👤 ${userName} joined room: ${roomId}`);
        
        // Send current canvas state
        const canvasState = roomManager.getCanvasState(roomId);
        socket.emit('canvas-state', { state: canvasState });
        
        // Broadcast updated users list
        const users = roomManager.getUsers(roomId);
        io.to(roomId).emit('users-update', users);
        
        // Notify others
        socket.to(roomId).emit('user-joined', { userId, userName, userColor });
    });
    
    // Drawing events
    socket.on('draw-start', (data) => {
        if (!socket.currentRoom) return;
        socket.to(socket.currentRoom).emit('draw-start', {
            userId,
            userName,
            userColor,
            ...data
        });
    });
    
    socket.on('drawing', (data) => {
        if (!socket.currentRoom) return;
        socket.to(socket.currentRoom).emit('drawing', {
            userId,
            userName,
            userColor,
            ...data
        });
    });
    
    socket.on('draw-end', (data) => {
        if (!socket.currentRoom) return;
        
        // Add to operation history
        roomManager.addOperation(socket.currentRoom, {
            type: 'draw',
            userId,
            userName,
            timestamp: Date.now(),
            ...data
        });
        
        // Update canvas state
        roomManager.updateCanvasState(socket.currentRoom);
        
        // Broadcast to others
        socket.to(socket.currentRoom).emit('draw-end', {
            userId,
            userName,
            userColor,
            ...data
        });
    });
    
    // Cursor movement
    socket.on('cursor-move', (data) => {
        if (!socket.currentRoom) return;
        socket.to(socket.currentRoom).emit('cursor-move', {
            userId,
            userName,
            userColor,
            x: data.x,
            y: data.y
        });
    });
    
    // Canvas operations
    socket.on('clear-canvas', (data) => {
        if (!socket.currentRoom) return;
        
        roomManager.addOperation(socket.currentRoom, {
            type: 'clear',
            userId,
            userName,
            timestamp: Date.now()
        });
        
        roomManager.clearCanvasState(socket.currentRoom);
        io.to(socket.currentRoom).emit('canvas-clear');
    });

    // Undo operation
    socket.on('undo-operation', (data) => {
        if (!socket.currentRoom) return;
        
        const result = roomManager.undoOperation(socket.currentRoom);
        
        if (result.success) {
            io.to(socket.currentRoom).emit('operation-undone', {
                canvasState: result.canvasState
            });
        }
    });
    
    // Redo operation
    socket.on('redo-operation', (data) => {
        if (!socket.currentRoom) return;
        
        const result = roomManager.redoOperation(socket.currentRoom);
        
        if (result.success) {
            io.to(socket.currentRoom).emit('operation-redone', {
                canvasState: result.canvasState
            });
        }
    });
    
    // Latency measurement
    socket.on('ping', () => {
        socket.emit('pong');
    });
    
    // Handle disconnection
    socket.on('disconnect', () => {
        console.log(`📱 Client disconnected: ${socket.id}`);
        
        if (socket.currentRoom) {
            roomManager.removeUser(socket.currentRoom, userId);
            
            const users = roomManager.getUsers(socket.currentRoom);
            io.to(socket.currentRoom).emit('users-update', users);
            
            socket.to(socket.currentRoom).emit('user-left', {
                userId,
                userName
            });
            
            // Clean up empty rooms
            if (users.length === 0) {
                roomManager.deleteRoom(socket.currentRoom);
                console.log(`🗑️  Room ${socket.currentRoom} deleted (empty)`);
            }
        }
    });
    
    // Error handling
    socket.on('error', (error) => {
        console.error(`Socket error for ${socket.id}:`, error);
    });
});

// Server configuration
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
    console.log('═══════════════════════════════════════════════════');
    console.log('🎨 Collaborative Canvas Server');
    console.log('═══════════════════════════════════════════════════');
    console.log(`🚀 Server running on http://${HOST}:${PORT}`);
    console.log(`📅 Started at: ${new Date().toISOString()}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log('═══════════════════════════════════════════════════');
    console.log('');
    console.log('💡 Tips:');
    console.log('   • Open http://localhost:3000 in multiple browsers');
    console.log('   • Check health: http://localhost:3000/health');
    console.log('   • Press Ctrl+C to stop the server');
    console.log('');
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('\n⚠️  SIGTERM signal received: closing server');
    server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('\n⚠️  SIGINT signal received: closing server');
    server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
    });
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('❌ Uncaught Exception:', error);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
    process.exit(1);
});

module.exports = { app, server, io };