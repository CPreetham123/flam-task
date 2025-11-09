/**
 * Operation History Manager
 * Handles undo/redo functionality with operation tracking
 */

class OperationHistory {
    constructor(maxHistorySize = 100) {
        this.history = [];
        this.currentIndex = -1;
        this.maxHistorySize = maxHistorySize;
    }

    /**
     * Add a new operation to history
     */
    addOperation(operation) {
        // Remove any operations after current index
        if (this.currentIndex < this.history.length - 1) {
            this.history = this.history.slice(0, this.currentIndex + 1);
        }

        // Add the new operation
        this.history.push({
            ...operation,
            id: this.generateOperationId(),
            addedAt: Date.now()
        });

        // Update current index
        this.currentIndex = this.history.length - 1;

        // Maintain max history size
        if (this.history.length > this.maxHistorySize) {
            const removeCount = this.history.length - this.maxHistorySize;
            this.history.splice(0, removeCount);
            this.currentIndex -= removeCount;
        }

        return this.history[this.currentIndex];
    }

    /**
     * Undo the last operation
     */
    undo() {
        if (!this.canUndo()) {
            return null;
        }

        this.currentIndex--;
        return this.history[this.currentIndex + 1];
    }

    /**
     * Redo the last undone operation
     */
    redo() {
        if (!this.canRedo()) {
            return null;
        }

        this.currentIndex++;
        return this.history[this.currentIndex];
    }

    /**
     * Check if undo is possible
     */
    canUndo() {
        return this.currentIndex >= 0;
    }

    /**
     * Check if redo is possible
     */
    canRedo() {
        return this.currentIndex < this.history.length - 1;
    }

    /**
     * Get all current operations (up to current index)
     */
    getCurrentOperations() {
        if (this.currentIndex < 0) {
            return [];
        }
        return this.history.slice(0, this.currentIndex + 1);
    }

    /**
     * Get the last operation
     */
    getLastOperation() {
        if (this.currentIndex >= 0) {
            return this.history[this.currentIndex];
        }
        return null;
    }

    /**
     * Clear all history
     */
    clear() {
        this.history = [];
        this.currentIndex = -1;
    }

    /**
     * Get history statistics
     */
    getStatistics() {
        const typeCount = {};
        const userCount = {};

        this.history.forEach(op => {
            typeCount[op.type] = (typeCount[op.type] || 0) + 1;
            if (op.userId) {
                userCount[op.userId] = (userCount[op.userId] || 0) + 1;
            }
        });

        return {
            totalOperations: this.history.length,
            currentIndex: this.currentIndex,
            canUndo: this.canUndo(),
            canRedo: this.canRedo(),
            redoStackSize: this.history.length - this.currentIndex - 1,
            operationsByType: typeCount,
            operationsByUser: userCount
        };
    }

    /**
     * Get operation count
     */
    getOperationCount() {
        return this.currentIndex + 1;
    }

    /**
     * Generate unique operation ID
     */
    generateOperationId() {
        return `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

module.exports = OperationHistory;