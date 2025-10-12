const Queue = require('async-queue');
const { config } = require('../config');

// Create a queue that processes one task at a time
const queue = new Queue();

// Function to add a task to the processing queue
const addToQueue = (task) => {
  queue.add(async () => {
    try {
      await task();
    } catch (error) {
      console.error('[QueueService] Task failed:', error);
    }
    // Wait for a configured delay before the next task starts
    await new Promise(resolve => setTimeout(resolve, config.POST_DELAY_MS || 1000));
  });
};

module.exports = {
  addToQueue,
};