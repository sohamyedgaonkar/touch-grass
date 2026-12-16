export class Hub {
    #sockets = new Map();
    add(accountId, socket) {
        const set = this.#sockets.get(accountId) ?? new Set();
        this.#sockets.set(accountId, set.add(socket));
        return () => {
            set.delete(socket);
            if (set.size === 0 && this.#sockets.get(accountId) === set)
                this.#sockets.delete(accountId);
        };
    }
    send(accountId, event) {
        const data = JSON.stringify(event);
        for (const socket of this.#sockets.get(accountId) ?? [])
            socket.send(data);
    }
    disconnect(accountId) {
        for (const socket of this.#sockets.get(accountId) ?? [])
            socket.close();
    }
}
