'use strict';

'require baseclass';

// Small page-local gate for Panel collectors. The key prevents repeated poll
// ticks from queuing duplicate work; the global limit bounds cross-module load.
const MAX_ACTIVE = 2;
const queue = [];
const queued = new Map();
const active = new Map();
let sequence = 0;

function pump() {
    while (active.size < MAX_ACTIVE && queue.length) {
        queue.sort((a, b) => a.priority - b.priority || a.sequence - b.sequence);
        const job = queue.shift();
        queued.delete(job.key);
        active.set(job.key, job.promise);

        Promise.resolve().then(job.task).then(job.resolve, job.reject).finally(() => {
            active.delete(job.key);
            pump();
        });
    }
}

function run(key, task, priority) {
    if (active.has(key))
        return active.get(key);

    if (queued.has(key))
        return queued.get(key).promise;

    let resolve, reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    const job = {
        key: key,
        task: task,
        priority: Number.isFinite(priority) ? priority : 20,
        sequence: sequence++,
        promise: promise,
        resolve: resolve,
        reject: reject
    };

    queued.set(key, job);
    queue.push(job);
    pump();
    return promise;
}

return baseclass.extend({ run: run });
