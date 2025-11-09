/**
 * Drawing State Manager
 * Handles canvas state synchronization and persistence
 */

class DrawingState {
    constructor() {
        this.operations = [];
        this.currentState = null;
        this.lastModified = Date.now();
    }

    /**
     * Add a drawing operation
     */
    addOperation(operation) {
        this.operations.push({
            ...operation,
            id: this.generateOperationId(),
            timestamp: Date.now()
        });
        this.lastModified = Date.now();
        this.updateState();
    }

    /**
     * Remove an operation by ID
     */
    removeOperation(operationId) {
        const index = this.operations.findIndex(op => op.id === operationId);
        if (index !== -1) {
            const removed = this.operations.splice(index, 1)[0];
            this.lastModified = Date.now();
            this.updateState();
            return removed;
        }
        return null;
    }

    /**
     * Get all operations
     */
    getAllOperations() {
        return [...this.operations];
    }

    /**
     * Clear all operations
     */
    clear() {
        this.operations = [];
        this.currentState = null;
        this.lastModified = Date.now();
    }

    /**
     * Update current state
     */
    updateState() {
        this.currentState = {
            operations: this.getAllOperations(),
            timestamp: this.lastModified
        };
    }

    /**
     * Get current canvas state
     */
    getCurrentState() {
        return this.currentState;
    }

    /**
     * Apply an operation
     */
    applyOperation(operation) {
        switch (operation.type) {
            case 'draw':
                this.addOperation({
                    type: 'draw',
                    path: operation.path,
                    color: operation.color,
                    size: operation.size,
                    tool: operation.tool,
                    userId: operation.userId,
                    userName: operation.userName
                });
                break;

            case 'clear':
                this.clear();
                break;

            default:
                console.warn(`Unknown operation type: ${operation.type}`);
        }
    }

    /**
     * Generate unique operation ID
     */
    generateOperationId() {
        return `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * Get operation count
     */
    getOperationCount() {
        return this.operations.length;
    }

    /**
     * Get state metadata
     */
    getMetadata() {
        return {
            operationCount: this.operations.length,
            lastModified: this.lastModified,
            stateSize: JSON.stringify(this.currentState || {}).length
        };
    }
}

module.exports = DrawingState;