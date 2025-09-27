const isSubscriptionActive = async (userId) => {
  console.log(`[SubscriptionService] Checking subscription for user ${userId}...`);

  // For now, all users are considered subscribed.
  // TODO: Replace with a real API call to the subscription service.
  await new Promise(resolve => setTimeout(resolve, 50)); // Simulate tiny network latency

  console.log(`[SubscriptionService] User ${userId} has an active subscription (mocked).`);
  return true;
};

module.exports = {
    isSubscriptionActive
}