/**
 * WebSocket Manager
 * Handles all real-time communication with the server
 */

class WebSocketManager {
    constructor(canvasManager) {
        this.canvasManager = canvasManager;
        this.socket = null;
        this.userId = null;
        this.userName = null;
        this.userColor = null;
        this.roomId = 'default-room';
        this.isConnected = false;
        
        // Latency tracking
        this.latency = 0;
        this.pingInterval = null;
        this.lastPingTime = null;
        
        // Remote cursors
        this.remoteCursors = new Map();
        
        this.connect();
    }

    connect() {
        this.socket = io({
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionAttempts: 5
        });

        this.setupEventListeners();
        this.updateStatus('Connecting...', false);
    }

    setupEventListeners() {
        // Connection events
        this.socket.on('connect', () => {
            console.log('✅ Connected to server');
            this.isConnected = true;
            this.updateStatus('Connected', true);
            this.joinRoom();
            this.startPingMonitoring();
        });

        this.socket.on('disconnect', () => {
            console.log('❌ Disconnected from server');
            this.isConnected = false;
            this.updateStatus('Disconnected', false);
            this.stopPingMonitoring();
        });

        this.socket.on('connect_error', (error) => {
            console.error('Connection error:', error);
            this.updateStatus('Connection Error', false);
        });

        // User initialization
        this.socket.on('user-init', (data) => {
            this.userId = data.userId;
            this.userName = data.userName;
            this.userColor = data.userColor;
            console.log('User initialized:', data);
        });

        // Drawing events - receiving from others
        this.socket.on('draw-start', (data) => {
            if (data.userId !== this.userId) {
                // Remote user started drawing
                console.log('Remote draw start:', data.userName);
            }
        });

        this.socket.on('drawing', (data) => {
            if (data.userId !== this.userId) {
                this.canvasManager.drawRemoteStroke(data);
            }
        });

        this.socket.on('draw-end', (data) => {
            if (data.userId !== this.userId) {
                // Draw the complete path for smoothness
                this.canvasManager.drawPath(data.path, data.color, data.size, data.tool);
            }
        });

        // Cursor tracking
        this.socket.on('cursor-move', (data) => {
            if (data.userId !== this.userId) {
                this.updateRemoteCursor(data);
            }
        });

        // Canvas operations
        this.socket.on('canvas-clear', () => {
            this.canvasManager.clearCanvas();
        });

        this.socket.on('canvas-state', (data) => {
            if (data.state) {
                this.canvasManager.loadCanvasState(data.state);
            }
        });

        // Undo/Redo operations
        this.socket.on('operation-undone', (data) => {
            this.canvasManager.loadCanvasState(data.canvasState);
        });

        this.socket.on('operation-redone', (data) => {
            this.canvasManager.loadCanvasState(data.canvasState);
        });

        // User management
        this.socket.on('users-update', (users) => {
            this.updateUsersList(users);
        });

        this.socket.on('user-joined', (data) => {
            console.log('👋 User joined:', data.userName);
            this.showNotification(`${data.userName} joined`, 'success');
        });

        this.socket.on('user-left', (data) => {
            console.log('👋 User left:', data.userName);
            this.showNotification(`${data.userName} left`, 'info');
            this.removeRemoteCursor(data.userId);
        });

        // Latency measurement
        this.socket.on('pong', () => {
            if (this.lastPingTime) {
                this.latency = Date.now() - this.lastPingTime;
                this.updateLatencyDisplay();
            }
        });

        // Error handling
        this.socket.on('error', (error) => {
            console.error('Socket error:', error);
        });
    }

    joinRoom() {
        this.socket.emit('join-room', { roomId: this.roomId });
    }

    // Drawing events - sending to server
    emitDrawStart(data) {
        this.socket.emit('draw-start', {
            roomId: this.roomId,
            ...data
        });
    }

    emitDrawing(data) {
        this.socket.emit('drawing', {
            roomId: this.roomId,
            ...data
        });
    }

    emitDrawEnd(data) {
        this.socket.emit('draw-end', {
            roomId: this.roomId,
            ...data
        });
    }

    emitCursorMove(point) {
        // Throttle cursor updates
        if (!this.lastCursorEmit || Date.now() - this.lastCursorEmit > 50) {
            this.socket.emit('cursor-move', {
                roomId: this.roomId,
                x: point.x,
                y: point.y
            });
            this.lastCursorEmit = Date.now();
        }
    }

    // Canvas operations
    requestUndo() {
        this.socket.emit('undo-operation', { roomId: this.roomId });
    }

    requestRedo() {
        this.socket.emit('redo-operation', { roomId: this.roomId });
    }

    clearCanvas() {
        this.socket.emit('clear-canvas', { roomId: this.roomId });
        this.canvasManager.clearCanvas();
    }

    // Remote cursors
    updateRemoteCursor(data) {
        const { userId, x, y, userName, userColor } = data;
        
        let cursor = this.remoteCursors.get(userId);
        
        if (!cursor) {
            cursor = this.createCursor(userId, userName, userColor);
            this.remoteCursors.set(userId, cursor);
            document.getElementById('cursorsContainer').appendChild(cursor.element);
        }
        
        // Update position
        cursor.element.style.left = `${x}px`;
        cursor.element.style.top = `${y}px`;
        cursor.element.style.opacity = '1';
        
        // Auto-fade after inactivity
        clearTimeout(cursor.fadeTimeout);
        cursor.fadeTimeout = setTimeout(() => {
            cursor.element.style.opacity = '0.3';
        }, 3000);
    }

    createCursor(userId, userName, userColor) {
        const cursorEl = document.createElement('div');
        cursorEl.className = 'remote-cursor';
        cursorEl.innerHTML = `
            <div class="cursor-dot" style="background: ${userColor};"></div>
            <div class="cursor-label" style="background: ${userColor};">${userName}</div>
        `;
        
        return {
            element: cursorEl,
            fadeTimeout: null
        };
    }

    removeRemoteCursor(userId) {
        const cursor = this.remoteCursors.get(userId);
        if (cursor) {
            cursor.element.remove();
            this.remoteCursors.delete(userId);
        }
    }

    // User list management
    updateUsersList(users) {
        const usersList = document.getElementById('usersList');
        const userCount = document.getElementById('userCount');
        
        if (!usersList) return;
        
        userCount.textContent = users.length;
        usersList.innerHTML = '';
        
        users.forEach(user => {
            const userItem = document.createElement('div');
            userItem.className = 'user-item';
            
            const isCurrentUser = user.userId === this.userId;
            
            userItem.innerHTML = `
                <div class="user-color" style="background: ${user.userColor};"></div>
                <span class="user-name">${user.userName}</span>
                ${isCurrentUser ? '<span class="user-badge">You</span>' : ''}
            `;
            
            usersList.appendChild(userItem);
        });
    }

    // Status updates
    updateStatus(text, connected) {
        const statusText = document.getElementById('statusText');
        const statusDot = document.getElementById('statusDot');
        
        if (statusText) statusText.textContent = text;
        if (statusDot) {
            statusDot.className = `status-dot ${connected ? 'connected' : 'disconnected'}`;
        }
    }

    updateLatencyDisplay() {
        const latencyEl = document.getElementById('latency');
        if (latencyEl) {
            latencyEl.textContent = `${this.latency}ms`;
        }
    }

    // Latency monitoring
    startPingMonitoring() {
        this.pingInterval = setInterval(() => {
            this.lastPingTime = Date.now();
            this.socket.emit('ping');
        }, 2000);
    }

    stopPingMonitoring() {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
    }

    // Notifications
    showNotification(message, type = 'info') {
        // Simple console notification - can be enhanced with UI toast
        console.log(`[${type.toUpperCase()}] ${message}`);
    }

    disconnect() {
        this.stopPingMonitoring();
        if (this.socket) {
            this.socket.disconnect();
        }
    }
}

// Export for global access
window.WebSocketManager = WebSocketManager;