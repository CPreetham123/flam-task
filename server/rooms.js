/**
 * Room Management System
 * Handles multiple drawing rooms and their state
 */

const OperationHistory = require('./operation-history');
const DrawingState = require('./drawing-state');

class RoomManager {
    constructor() {
        this.rooms = new Map();
    }

    /**
     * Get or create a room
     */
    getRoom(roomId) {
        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, {
                id: roomId,
                users: new Map(),
                operationHistory: new OperationHistory(),
                drawingState: new DrawingState(),
                canvasState: null,
                createdAt: Date.now()
            });
            console.log(`✨ Room created: ${roomId}`);
        }
        return this.rooms.get(roomId);
    }

    /**
     * Delete a room
     */
    deleteRoom(roomId) {
        if (this.rooms.has(roomId)) {
            const room = this.rooms.get(roomId);
            room.users.clear();
            room.operationHistory.clear();
            this.rooms.delete(roomId);
            return true;
        }
        return false;
    }

    /**
     * Add user to room
     */
    addUser(roomId, user) {
        const room = this.getRoom(roomId);
        room.users.set(user.userId, {
            userId: user.userId,
            userName: user.userName,
            userColor: user.userColor,
            socketId: user.socketId,
            joinedAt: Date.now()
        });
    }

    /**
     * Remove user from room
     */
    removeUser(roomId, userId) {
        const room = this.rooms.get(roomId);
        if (room) {
            room.users.delete(userId);
        }
    }

    /**
     * Get all users in a room
     */
    getUsers(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return [];
        return Array.from(room.users.values());
    }

    /**
     * Add operation to room history
     */
    addOperation(roomId, operation) {
        const room = this.getRoom(roomId);
        room.operationHistory.addOperation(operation);
        room.drawingState.addOperation(operation);
    }

    /**
     * Undo last operation
     */
    undoOperation(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return { success: false, message: 'Room not found' };
        }

        const undone = room.operationHistory.undo();
        if (!undone) {
            return { success: false, message: 'Nothing to undo' };
        }

        // Rebuild canvas state
        const canvasState = this.rebuildCanvasState(roomId);
        room.canvasState = canvasState;

        return {
            success: true,
            canvasState: canvasState,
            operation: undone
        };
    }

    /**
     * Redo last undone operation
     */
    redoOperation(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return { success: false, message: 'Room not found' };
        }

        const redone = room.operationHistory.redo();
        if (!redone) {
            return { success: false, message: 'Nothing to redo' };
        }

        // Rebuild canvas state
        const canvasState = this.rebuildCanvasState(roomId);
        room.canvasState = canvasState;

        return {
            success: true,
            canvasState: canvasState,
            operation: redone
        };
    }

    /**
     * Rebuild canvas state from operation history
     */
    rebuildCanvasState(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return null;

        const operations = room.operationHistory.getCurrentOperations();
        
        // In production, this would render operations to a server-side canvas
        // For this implementation, we return the operations for client-side rendering
        return {
            operations: operations,
            timestamp: Date.now()
        };
    }

    /**
     * Update canvas state
     */
    updateCanvasState(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return;

        room.canvasState = this.rebuildCanvasState(roomId);
    }

    /**
     * Get canvas state
     */
    getCanvasState(roomId) {
        const room = this.rooms.get(roomId);
        return room ? room.canvasState : null;
    }

    /**
     * Clear canvas state
     */
    clearCanvasState(roomId) {
        const room = this.rooms.get(roomId);
        if (room) {
            room.canvasState = null;
        }
    }

    /**
     * Get total number of rooms
     */
    getRoomsCount() {
        return this.rooms.size;
    }

    /**
     * Get total number of users across all rooms
     */
    getTotalUsersCount() {
        let total = 0;
        this.rooms.forEach(room => {
            total += room.users.size;
        });
        return total;
    }
}

module.exports = RoomManager;